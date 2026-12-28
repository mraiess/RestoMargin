import assert from "node:assert/strict"
import {chromium} from "playwright-core"
import {offer} from "./offer.mjs"
import {pageHTML} from "./preview.mjs"

const launch=offer(45,12,16)
assert.deepEqual([launch.added,launch.sales,launch.margin,launch.floor,launch.required],[6,2000,-700,4544,8])
assert.equal(offer(46,12,16).margin,900)
assert.equal(offer(45,12,18).margin,400)
assert.equal(offer(45,0,40).margin,-4000)
for(let p=40;p<=49;p++)for(let n=0;n<=30;n++)for(let stock=10;stock<=40;stock++){
  const {added,sales,margin,floor,required}=offer(p,n,stock)
  assert.equal(added,Math.min(n,stock-10))
  assert.equal(sales,added*1400-(10+added)*(4900-p*100))
  assert.equal(margin,sales-450*added)
  assert.equal(margin>=0,added>=required)
  assert.equal(margin>=0,p*100>=floor)
  assert.ok(floor*(10+added)>=49000+added*3950 && (floor-1)*(10+added)<49000+added*3950)
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM??"/usr/bin/chromium"})
try {
  const page=await browser.newPage()
  const errors=[]
  page.on("pageerror",e=>errors.push(e.message))
  await page.setContent(pageHTML())
  await page.waitForSelector("#margin:not(:empty)",{timeout:4000})
  await page.addScriptTag({path:"node_modules/axe-core/axe.min.js"})
  for (const lang of ["fr","en"]){
    assert.equal(await page.locator("html").getAttribute("lang"),lang)
    for(const width of [320,390,768,1024,1366]){
      await page.setViewportSize({width,height:910})
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),String(width))
    }
    await page.setViewportSize({width:320,height:740})
    await page.locator("#price").press("ArrowRight")
    assert.equal(await page.innerText("#mobileDelta"),await page.innerText("#margin"))
    assert.ok(await page.locator("#mobileDelta").isVisible())
    await page.setViewportSize({width:1366,height:910})
    assert.equal(await page.locator("#price").inputValue(),"46")
    assert.match(await page.innerText("#margin"),/\+9[.,]00/)
    await page.click("#reset")
    assert.match(await page.innerText("#margin"),/−7[.,]00/)
    await page.click("#tryPrice")
    assert.match(await page.innerText("#margin"),/\+9[.,]00/)
    await page.click("#reset")
    await page.click("#tryStock")
    assert.match(await page.innerText("#margin"),/\+4[.,]00/)
    await page.click("#reset")
    const findings=await page.evaluate(async()=>(await window.axe.run({runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa"]}})).violations.map(v=>[v.id,v.nodes[0].target]))
    assert.deepEqual(findings,[])
    await page.click("#language")
  }
  assert.deepEqual(errors,[])
  console.log("Offer preview passed 9,610 scenarios, both languages, controls, keyboard, sampled axe checks and five widths")
} finally {await browser.close()}
