import test from "node:test"
import assert from "node:assert/strict"
import {api} from "../src/api.ts"
import {openStore} from "../src/store.ts"
import {seed,order,session} from "./fixtures.ts"

function setup() {
  const db = openStore(":memory:")
  seed(db)
  const handle = api(db,new Map([["key",session],["other",{...session,tenant:"b"}],
    ["boss",{...session,user:"boss"}]]))
  const call = (path:string,body?:unknown,token="key")=>handle(new Request("http://localhost/api/"+path,{
    method:body?"POST":"GET",headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},
    body:body ? JSON.stringify(body) : undefined
  }))
  return {db,call}
}

test("session isolation and strict checkout contract",async t=>{
  const {db,call} = setup()
  t.after(()=>db.close())
  assert.equal((await call("menu",undefined,"bad")).status,401)
  for (const invalid of [{...order,tenant:"b"},{...order,role:"owner"},
    {...order,lines:[{...order.lines[0],price:1}]},{...order,lines:[null]},
    {...order,discount:{value:300,reason:""}},{...order,ticketId:"x\0y"}]){
    assert.equal((await call("checkout",invalid)).status,400)
  }
  const menu = await call("menu")
  assert.equal(menu.headers.get("cache-control"),"no-store")
  assert.deepEqual(await menu.json(),[{name:"Tacos",price:3500,sku:"T",stock:1}])
  const response = await call("checkout",order)
  assert.equal(response.status,200)
  const receipt = await response.json()
  assert.doesNotMatch(JSON.stringify(receipt),/cost|margin|internal/i)
  assert.deepEqual(await (await call("checkout",order)).json(),receipt)
  assert.equal((await call("checkout",{...order,tender:5500})).status,409)
  assert.equal((await call("checkout",{...order,ticketId:"next"})).status,409)
  const refund = {ticketId:"t1",eventId:"e",action:{kind:"refund",value:100,reason:"return"}}
  assert.equal((await call("actions",refund,"other")).status,400)
  assert.equal((await call("actions",refund)).status,200)
  assert.equal((await (await call("checkout",order,"other")).json()).total,2000)
  db.exec("DELETE FROM users WHERE id='boss'")
  assert.equal((await call("menu",undefined,"boss")).status,403)
})
test("owner report access fails closed for cashier",async t=>{
  const {db,call} = setup()
  t.after(()=>db.close())
  assert.equal((await call("report")).status,403)
  assert.equal((await call("report?role=owner")).status,403)
})

test("owner totals reconcile discounted sales and refunds without mixing tenants",async t=>{
  const {db,call} = setup()
  t.after(()=>db.close())
  await call("checkout",order,"other")
  await call("checkout",{...order,discount:{value:500,reason:"voucher"}})
  await call("actions",{ticketId:"t1",eventId:"refund",action:{kind:"refund",value:1000,reason:"late"}})
  await call("actions",{ticketId:"t1",eventId:"cancel",action:{kind:"cancel",reason:"mistake"}})
  const response = await call("report",undefined,"boss")
  assert.equal(response.status,200)
  const data = await response.json()
  assert.equal(data.sales,3000)
  assert.equal(data.refunds,1000)
  assert.equal(data.cash,2000)
  assert.equal(data.cost,1450)
  assert.equal(data.grossMargin,550)
  assert.equal(data.tickets,1)
  assert.deepEqual(data.exceptions.map((e:{kind:string})=>e.kind).sort(),["cancel","discount","refund"])
  assert.equal(data.lastSync,null)
  assert.ok(Date.parse(data.asOf))
})
