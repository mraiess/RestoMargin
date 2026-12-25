import test from "node:test"
import assert from "node:assert/strict"
import {checkout} from "../src/checkout.ts"

const menu = new Map(["A","B"].map(sku=>[sku,{name:sku,stock:2,price:100,cost:60}]))
const a = {sku:"A",quantity:1}
const b = {sku:"B",quantity:1}
const order = {ticketId:"t1",lines:[a,b,a],tender:500}
test("lost response replays original receipt despite depleted stock and reordered lines",()=>{
  const saved = checkout(menu,order)
  const replay = checkout(saved.catalog,{...order,lines:[b,{...a,quantity:2}]},saved.ticket)
  assert.deepEqual(replay.ticket.receipt,saved.ticket.receipt)
  assert.equal(replay.ticket.receipt.ticketId,"t1")
  assert.equal(replay.catalog.get("B")?.stock,1)
  assert.equal(replay.posting,null)
  assert.throws(()=>checkout(saved.catalog,{...order,lines:[a]},saved.ticket),/conflict/)
  assert.throws(()=>checkout(saved.catalog,{...order,tender:600},saved.ticket),/conflict/)
  assert.throws(()=>checkout(menu,{...order,ticketId:" "}))
})

test("kitchen instructions are bound to paid lines, price, stock and retry identity",()=>{
  const preparation={channel:"takeaway" as const,extras:["B"],without:"oignon",note:"bien cuit"}
  const first=checkout(menu,{...order,preparation})
  assert.deepEqual(first.ticket.receipt.preparation,preparation)
  assert.equal(first.ticket.receipt.total,300)
  assert.equal(first.catalog.get("B")?.stock,1)
  for (const change of [{note:"autre"},{channel:"dineIn" as const},{extras:[]},{without:"sel"}]) {
    assert.throws(()=>checkout(menu,{...order,preparation:{...preparation,...change}},first.ticket),/conflict/)
  }
  for (const extras of [["missing"],["B","B"]]) {
    assert.throws(()=>checkout(menu,{...order,preparation:{...preparation,extras}}),/Invalid/)
  }
})
