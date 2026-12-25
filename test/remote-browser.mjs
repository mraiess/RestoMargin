import test from "node:test"
import {createHash,X509Certificate} from "node:crypto"
import assert from "node:assert/strict"
import {once} from "node:events"
import {execFileSync} from "node:child_process"
import {mkdtempSync,readFileSync,rmSync} from "node:fs"
import {join} from "node:path"
import {tmpdir} from "node:os"
import {chromium,devices} from "playwright-core"
import {application,server} from "../src/http.ts"
import {receiver,startSync} from "../src/remote.ts"
import {openStore} from "../src/store.ts"
import {seed,session} from "./fixtures.ts"

test("two browser clients, owner endpoint outage, till restart and automatic replay",{timeout:35000},async t=>{
  const dir=mkdtempSync(join(tmpdir(),"rm-devices-"))
  const file=join(dir,"till.sqlite")
  let source=openStore(file)
  const mirror=openStore(join(dir,"owner.sqlite"))
  seed(source)
  execFileSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-days","1","-subj","/CN=localhost",
    "-addext","subjectAltName=IP:127.0.0.1","-keyout",join(dir,"key"),"-out",join(dir,"cert")],{stdio:"ignore"})
  const tls={key:readFileSync(join(dir,"key")),cert:readFileSync(join(dir,"cert"))}
  const config={tenant:"a",ownerKey:"o".repeat(48),secret:"s".repeat(48)}
  const remote=receiver(mirror,config,tls).listen(0,"127.0.0.1")
  await once(remote,"listening")
  const port=remote.address().port
  const target={...config,url:"https://127.0.0.1:"+port,ca:tls.cert}
  const till=server(application(source,new Map([["test",session]]))).listen(0,"127.0.0.1")
  await once(till,"listening")
  // Trust only this run's ephemeral test certificate in the isolated browser, including its worker.
  const key=new X509Certificate(tls.cert).publicKey.export({format:"der",type:"spki"})
  const pin=createHash("sha256").update(key).digest("base64")
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM??"/usr/bin/chromium",
    args:["--ignore-certificate-errors-spki-list="+pin]})
  let stop=startSync(source,target,250)
  t.after(async()=>{
    stop()
    await browser.close()
    till.close()
    remote.close()
    source.close()
    mirror.close()
    rmSync(dir,{recursive:true})
  })
  const viewer=await browser.newPage({...devices["Pixel 7"]})
  const cashier=await browser.newPage()
  async function enter(page,url,key) {
    await page.goto(url)
    await page.fill("#token",key)
    await page.click("#login button")
  }
  await enter(viewer,target.url,config.ownerKey)
  await viewer.waitForFunction(()=>/Casablanca/.test(document.querySelector("#sync").textContent),undefined,{timeout:6500})
  assert.equal(await viewer.locator('link[rel="manifest"]').count(),1)
  await viewer.waitForFunction(()=>!!navigator.serviceWorker.controller,undefined,{timeout:5000})
  assert.ok(await viewer.evaluate(()=>navigator.maxTouchPoints>0))
  const last=await viewer.innerText("#sync")
  await enter(cashier,"http://127.0.0.1:"+till.address().port,"test")
  async function disconnect(service) {
    const stopped=once(service,"close")
    service.close()
    service.closeAllConnections()
    await stopped
  }
  await disconnect(remote)
  await cashier.click("#products button")
  await cashier.click("#exact")
  await cashier.click("#pay")
  await cashier.waitForFunction(()=>document.querySelector("#sync").textContent.includes("en attente"))
  await viewer.waitForFunction(()=>document.querySelector("#message").textContent.includes("Hors ligne"))
  assert.equal(await viewer.innerText("#sync"),last)
  stop()
  await disconnect(till)
  source.close()
  source=openStore(file)
  stop=startSync(source,target,250)
  remote.listen(port,"127.0.0.1")
  await once(remote,"listening")
  await viewer.waitForFunction(()=>document.querySelector("#metrics").textContent.includes("20.50 MAD"))
  assert.match(await viewer.innerText("#metrics"),/35.00 MAD/)
  assert.notEqual(await viewer.innerText("#sync"),last)
  assert.match(await viewer.innerText("#metrics"),/Ventes nettes/)
  for (const width of [320,390,430]) {
    await viewer.setViewportSize({width,height:840})
    assert.ok(await viewer.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  await viewer.screenshot({path:"dist/remote-phone.png",fullPage:true})
  const cached=await viewer.evaluate(async()=>{
    const cache=await caches.open((await caches.keys())[0])
    return (await cache.keys()).map(item=>new URL(item.url).pathname)
  })
  assert.ok(cached.includes("/") && cached.includes("/manifest.webmanifest"))
  assert.ok(!cached.some(path=>path.startsWith("/api/") || path==="/sync"))
  await viewer.context().setOffline(true)
  await viewer.reload()
  await viewer.waitForSelector("#login")
  assert.equal(await viewer.inputValue("#token"),"")
  assert.equal(await viewer.innerText("#metrics"),"")
  assert.deepEqual(await viewer.evaluate(()=>Object.keys(localStorage)),[])
  assert.equal(mirror.prepare("SELECT count(*) n FROM cash").get().n,1)
  assert.equal(source.prepare("SELECT stock FROM menu WHERE tenant='a'").get().stock,0)
})
