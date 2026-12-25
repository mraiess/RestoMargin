import test from "node:test"
import assert from "node:assert/strict"
import {once} from "node:events"
import {mkdtempSync,rmSync} from "node:fs"
import {join} from "node:path"
import {tmpdir} from "node:os"
import {chromium} from "playwright-core"
import {openStore} from "../src/store.ts"
import {application,server} from "../src/http.ts"

test("installed Chromium desktop pilot starts from its public shell after an offline restart",{timeout:30000},async t=>{
  const home=mkdtempSync(join(tmpdir(),"rm-install-"))
  const db=openStore(join(home,"store.sqlite"))
  const host=server(application(db)).listen(0,"127.0.0.1")
  await once(host,"listening")
  const url="http://127.0.0.1:"+host.address().port+"/"
  const launch=()=>chromium.launchPersistentContext(join(home,"profile"),{
    executablePath:process.env.CHROMIUM??"/usr/bin/chromium",
    env:{...process.env,HOME:home,XDG_DATA_HOME:home,XDG_CONFIG_HOME:home,XDG_CACHE_HOME:home},
    args:["--no-first-run","--disable-background-networking"]
  })
  let context
  t.after(async()=>{
    await context?.close()
    host.close()
    db.close()
    rmSync(home,{force:true,recursive:true})
  })
  context=await launch()
  const page=await context.newPage()
  await page.goto(url)
  await page.evaluate(()=>navigator.serviceWorker.ready)
  const client=await context.newCDPSession(page)
  assert.deepEqual((await client.send("Page.getInstallabilityErrors")).installabilityErrors,[])
  const options={manifestId:url}
  await client.send("PWA.install",{...options,installUrlOrBundleUrl:url})
  await client.send("PWA.changeAppUserSettings",{...options,displayMode:"standalone"})
  await context.close()
  host.close()
  await once(host,"close")
  context=await launch()
  const cdp=await context.newCDPSession(await context.newPage())
  const opened=context.waitForEvent("page",{timeout:7000})
  const {targetId}=await cdp.send("PWA.launch",options)
  assert.ok(targetId)
  const app=await opened
  assert.equal(app.url(),url)
  await app.waitForSelector("#auth",{timeout:6000})
  assert.equal(await app.evaluate(()=>matchMedia("(display-mode: standalone)").matches),true)
  assert.equal(await app.isVisible("#workspace"),false)
  host.listen(Number(new URL(url).port),"127.0.0.1")
  await once(host,"listening")
  await app.click("#previewTill")
  await app.waitForSelector("#caisse")
  await app.click("#products button:enabled")
  await app.click("#exact")
  await app.click("#pay")
  await app.waitForSelector("#lastReceipt code")
  await cdp.send("PWA.uninstall",options)
})

test("operator exercise prints two independent pages with a blind cashier sheet",async t=>{
  const {execFileSync}=await import("node:child_process")
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM??"/usr/bin/chromium"})
  t.after(()=>browser.close())
  const page=await browser.newPage()
  await page.goto(new URL("../docs/pilot.html",import.meta.url).href)
  await page.setViewportSize({width:320,height:720})
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const pdf=await page.pdf({format:"A4",printBackground:true,path:"dist/fiche-pilote.pdf"})
  const pages=execFileSync("pdftotext",["-layout","-","-"],{input:pdf}).toString().split("\f").filter(item=>item.trim())
  assert.equal(pages.length,2)
  assert.match(pages[0],/Caissier/)
  assert.doesNotMatch(pages[0],/38,00|18,50|14,50|Marge/)
  assert.match(pages[1],/38,00/)
  assert.match(pages[1],/18,50/)
  assert.match(pages[1],/Temps/)
})
