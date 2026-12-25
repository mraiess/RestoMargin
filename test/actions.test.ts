import test from "node:test"
import assert from "node:assert/strict"
import {checkout} from "../src/checkout.ts"
import {act,type Actor} from "../src/actions.ts"

const actor:Actor = {id:"operator",role:"cashier"}
const order = {ticketId:"a",lines:[{sku:"T",quantity:1}],tender:80,
  discount:{value:20,reason:"voucher"}}
const menu = new Map([["T",{name:"T",stock:1,cost:50,price:100}]])
test("audited discount reduces tender required, cash and margin once",()=>{
  const sale = checkout(menu,order,undefined,actor)
  assert.equal(sale.ticket.receipt.total,80)
  assert.equal(sale.posting?.drawerIncrease,80)
  assert.equal(sale.posting?.grossMargin,30)
  assert.equal(sale.audit?.operator,"operator")
  assert.equal(sale.audit?.ticketId,"a")
  assert.equal(sale.audit?.reason,"voucher")
  assert.ok(Date.parse(sale.audit!.at))
  assert.equal(checkout(menu,order,sale.ticket,actor).audit,null)
  assert.throws(()=>checkout(menu,{...order,discount:undefined},sale.ticket,actor),/conflict/)
  assert.throws(()=>checkout(menu,order))
  assert.throws(()=>checkout(menu,{...order,discount:{value:101,reason:"x"}},undefined,actor))
})
test("linked actions preserve history, cap cumulative refunds and never restock implicitly",()=>{
  const {ticket,catalog} = checkout(menu,order,undefined,actor)
  const cancel = act(actor,{kind:"cancel",reason:"mistake"},ticket,[])
  const refund = act(actor,{kind:"refund",value:30,reason:"return"},ticket,[cancel])
  const history = [cancel,refund]
  assert.throws(()=>act(actor,{kind:"cancel",reason:"again"},ticket,history))
  for (const value of [0,-1,0.5,51]) {
    assert.throws(()=>act(actor,{kind:"refund",value,reason:"return"},ticket,history))
  }
  const last = act(actor,{kind:"refund",value:50,reason:"return"},ticket,history)
  assert.equal(last.cash,-50)
  assert.equal(cancel.cash,0)
  assert.equal(last.ticketId,"a")
  assert.equal(history.length,2)
  assert.equal(catalog.get("T")?.stock,0)
  assert.equal(ticket.receipt.total,80)
})
test("drawer requires authorized operator and a reason, ticket optional",()=>{
  const action = {kind:"openDrawer",reason:"count"} as const
  assert.equal(act(actor,action).ticketId,null)
  assert.throws(()=>act(actor,{...action,reason:" "}))
  assert.throws(()=>act({...actor,id:""},action))
  assert.throws(()=>act({...actor,role:"invalid" as Actor["role"]},action))
  assert.throws(()=>act(actor,{kind:"cancel",reason:"error"}))
})
