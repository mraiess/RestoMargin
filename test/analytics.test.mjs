import test from "node:test"
import assert from "node:assert/strict"
import {series} from "../web/analytics.mjs"
test("charts use Casablanca dates, fill missing days, keep negative margins and group by SKU",()=>{
  const row={at:"2026-12-22T23:30:00Z",cash:1200,margin:-100,
    receipt:{items:[{sku:"T",name:"Tacos",quantity:2}]}}
  const result=series([row,row,{...row,at:"2026-12-15T10:00:00Z"}],7,"2026-12-25T12:00:00Z")
  assert.equal(result.days.length,7)
  assert.deepEqual(result.days[4],{day:"2026-12-23",cash:2400,margin:-200})
  assert.equal(result.days[5].cash,0)
  assert.equal(result.mix[0].quantity,4)
  assert.equal(result.rows.length,2)
  assert.equal(series([],30,row.at).mix.length,0)
})
