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

import {periodBounds,rankDishes} from "../web/analytics.mjs"
test("calendar presets and custom range use local midnight, expenses follow their own date",()=>{
  const now="2026-12-27T23:30:00Z"
  assert.deepEqual(periodBounds("week",now),{from:"2026-12-28",to:"2026-12-28"})
  assert.equal(periodBounds("month",now).from,"2026-12-01")
  assert.equal(periodBounds("year",now).from,"2026-01-01")
  const expenses=[{value:700,at:now},{value:100,at:"2026-12-27T12:00:00Z"}]
  const today=series([],"today",now,expenses)
  assert.equal(today.expenses,700)
  assert.equal(today.days.length,24)
  assert.equal(series([],{from:"2026-12-27",to:"2026-12-27"},now,expenses).expenses,100)
})
test("item margins reconcile after a ticket discount or refund without using current cost",()=>{
  const items=[{sku:"A",name:"A",unitPrice:200,quantity:2},{sku:"B",name:"B",unitPrice:100,quantity:1}]
  const rows=[{cash:401,cost:230,costs:[150,80],receipt:{items}}]
  const {ranking}=rankDishes(rows)
  assert.deepEqual(ranking.map(p=>p.margin),[170,1])
  assert.equal(rankDishes([{...rows[0],costs:undefined}]).excluded,1)
})

import {simulate,rush} from "../web/performance.mjs"
test("price scenario uses whole units, negative margin and safe centimes",()=>{
  assert.deepEqual(simulate(3500,1450,3000,10),{before:20500,after:15500,unit:1550,needed:14})
  assert.equal(simulate(3500,1450,1450,10).needed,null)
  assert.equal(simulate(3500,1450,1400,10).after,-500)
  assert.equal(simulate(3500,1450,3000,0),null)
  assert.equal(simulate(Number.MAX_SAFE_INTEGER,1450,3000,1000),null)
})
test("rush analysis separates kitchen and pickup waits and preserves unknown timings",()=>{
  const at="2026-12-02T23:05:00Z",local="2026-12-03T00:05"
  const rows=[{at,local,cooking:"2026-12-02T23:06:00Z",ready:"2026-12-02T23:10:00Z",collected:"2026-12-02T23:13:00Z"},
    {at,local},{at,local,stage:4,cooking:"2026-12-02T23:08:00Z"}]
  const peak=rush(rows)[0]
  assert.deepEqual([peak.hour,peak.count,peak.wait,peak.prep,peak.pickup],["00",3,60,240,180])
  assert.equal(rush([{at,local}])[0].prep,null)
  assert.equal(rush([{...rows[0],stage:3,events:[{kind:"cancel"}]}])[0].wait,null)
})
