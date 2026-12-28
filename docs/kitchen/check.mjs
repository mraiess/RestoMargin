import {readFileSync} from "node:fs"
import {chromium} from "playwright-core"
import assert from "node:assert/strict"
import {once} from "node:events"
import {preview} from "./preview.mjs"
const server=preview().listen(0,"127.0.0.1")
await once(server,"listening")
const url="http://127.0.0.1:"+server.address().port
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium"})
try {
  const context=await browser.newContext({viewport:{width:1366,height:880},reducedMotion:"reduce"})
  const errors=[]
  context.on("page",p=>p.on("pageerror",e=>errors.push(e.message)))
  context.setDefaultTimeout(5000)
  const page=await context.newPage()
  await page.goto(url)
  const click=s=>page.locator(s).click()
  async function audit(view){
    await view.evaluate(readFileSync(new URL("../../node_modules/axe-core/axe.min.js",import.meta.url),"utf8"))
    const findings=await view.evaluate(async()=>(await axe.run()).violations.map(v=>[v.id,v.nodes[0].target]))
    assert.deepEqual(findings,[])
  }
  await page.locator("#order348").waitFor()
  await audit(page)
  const count=()=>page.locator('[data-filter="fries"] strong').innerText()
  const before=Number(await count())
  await click('[data-filter="fries"]')
  assert.ok(await page.locator("#order350").isVisible())
  assert.equal(await page.locator("#order351").count(),0)
  await click('[data-filter="fries"]')
  await click('#order350 [data-item="fries"]')
  assert.equal(Number(await count()),before-2)
  await click("#undo")
  assert.equal(Number(await count()),before)
  const popup=context.waitForEvent("page")
  await click("#pickup")
  const display=await popup
  await display.locator("#making [data-number='348']").waitFor()
  await click("#order348 .next")
  await display.locator("#ready [data-number='348']").waitFor()
  assert.doesNotMatch(await display.innerText("body"),/onion|burger|tacos|MAD|takeaway/i)
  await click("#order348 .next")
  await display.locator("[data-number='348']").waitFor({state:"detached"})
  await click("#undo")
  await display.locator("#ready [data-number='348']").waitFor()
  await click("#add")
  await click("#order352 .next")
  await page.reload()
  await page.locator("#lane1 #order352").waitFor()
  await click("#lang")
  assert.ok((await page.innerText("#lane1")).includes("En préparation"))
  await click("#theme")
  for(const width of [320,390,768,1024,1366]){
    for(const p of [page,display]){
      await p.setViewportSize({width,height:812})
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),p.url()+" "+width)
    }
  }
  await audit(page)
  await audit(display)
  await click("#reset")
  await page.locator("#lane1 #order348").waitFor()
  assert.equal(await page.locator("#order352").count(),0)
  assert.deepEqual(errors,[])
  console.log("Prep totals, filters, pickup sync, handoff, undo, refresh, FR, theme, 5 widths and reset passed")
} finally {await browser.close();server.close()}
