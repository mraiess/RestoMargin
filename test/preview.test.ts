import test from "node:test"
import assert from "node:assert/strict"
import {openStore} from "../src/store.ts"
import {application} from "../src/http.ts"

test("preview on an empty installation is disposable and isolated",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const handle=application(db)
  const call=async (route:string,token="",body?:object)=>handle(new Request("http://localhost/api/"+route,{
    method:body?"POST":"GET",body:body?JSON.stringify(body):undefined,
    headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"}
  }))
  const {token}=await (await call("preview","",{})).json()
  assert.ok(token)
  const data=await (await call("report",token)).json()
  assert.ok(data.tickets>30)
  assert.equal(data.cash-data.cost,data.grossMargin)
  assert.equal((await call("settings",token,{name:"Test"})).status,200)
  assert.equal(db.prepare("SELECT count(*) n FROM tenants").get()?.n,0)
  assert.equal((await call("logout",token,{})).status,200)
  assert.equal((await call("me",token)).status,401)
})

test("cashier preview has an isolated till and no reporting or account permissions",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const handle=application(db)
  const call=async (route:string,token="",body?:object)=>handle(new Request("http://localhost/api/"+route,{
    method:body?"POST":"GET",body:body?JSON.stringify(body):undefined,
    headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"}
  }))
  const {token}=await (await call("preview","",{role:"cashier"})).json()
  const profile=await (await call("me",token)).json()
  assert.equal(profile.role,"cashier")
  assert.equal(profile.restaurantId,undefined)
  for (const route of ["staff","catalog","cash","report","tickets","stock","revision","sessions"]) {
    assert.equal((await call(route,token)).status,403)
  }
  assert.equal((await call("staff",token,{role:"owner"})).status,403)
  const menu=await (await call("menu",token)).json()
  assert.doesNotMatch(JSON.stringify(menu),/cost|margin|revenue/i)
  const item=menu.find((p:{stock:number})=>p.stock>0)
  const order={ticketId:"demo",lines:[{sku:item.sku,quantity:1}],tender:item.price}
  assert.equal((await call("checkout",token,order)).status,200)
  assert.equal((await call("logout",token,{})).status,200)
  assert.equal(db.prepare("SELECT count(*) n FROM tickets").get()?.n,0)
  assert.equal((await call("preview","",{role:"arbitrary"})).status,400)
})
