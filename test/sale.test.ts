import test from "node:test"
import assert from "node:assert/strict"
import {allowed, cashSale} from "../src/sale.ts"
const p = {name:"Tacos",price:3500,cost:1450,stock:2}
const menu = new Map([["T",p]])
const line = (quantity:number) => ({sku:"T",quantity})
test("exact stock, change, cash movement and gross margin",()=>{
  const result = cashSale(menu,[line(2)],10000)
  assert.equal(result.receipt.change,3000)
  assert.deepEqual(result.internal,{cost:2900,grossMargin:4100,drawerIncrease:7000})
  assert.equal(result.catalog.get("T")?.stock,0)
  assert.throws(()=>cashSale(result.catalog,[line(1)],3500),/stock/)
  assert.equal("cost" in result.receipt.items[0],false)
})
test("split lines cannot bypass stock checks",()=>{
  assert.throws(()=>cashSale(menu,[line(1),line(2)],20000),/stock/)
})
test("failed baskets leave inputs intact",()=>{
  assert.throws(()=>cashSale(menu,[line(1),{sku:"?",quantity:1}],9000),/Unknown/)
  assert.throws(()=>cashSale(menu,[line(1)],3499),/cash/)
  assert.equal(p.stock,2)
})
test("reject empty, fractional, negative and unsafe inputs",()=>{
  assert.throws(()=>cashSale(menu,[],100))
  for(const n of [0,-1,0.2,Infinity,NaN,2**53]) assert.throws(()=>cashSale(menu,[line(n)],5000))
  assert.throws(()=>cashSale(menu,[line(1)],3500.5))
})
test("cashier permissions match Q6",()=>{
  for(const a of ["cancel","refund","discount","openDrawer"]) assert.ok(allowed("cashier",a))
  for(const a of ["editPrice","readRevenue"]) {
    assert.ok(!allowed("cashier",a))
    assert.ok(allowed("owner",a))
  }
  assert.ok(!allowed("cashier","unknown"))
})
