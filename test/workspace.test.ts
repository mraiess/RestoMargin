import test from "node:test"
import assert from "node:assert/strict"
import {mkdtempSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {openStore} from "../src/store.ts"
import {workspace} from "./provision.ts"

const credentials = {email:"owner@example.test",password:"sample-only-1234"}
const signup = {...credentials,restaurant:"Snack Amal",name:"Amal"}
function client(handle:ReturnType<typeof workspace>) {
  return async (path:string,body?:unknown,token="")=>{
    const result = await handle(new Request("http://localhost/api/"+path,{
      method:body?"POST":"GET",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
      body:body?JSON.stringify(body):undefined
    }))
    return {status:result.status,data:await result.json()}
  }
}

test("restaurant signup, restart, expiry, logout and login throttling",async t=>{
  const dir = mkdtempSync(join(tmpdir(),"rm-account-"))
  const file = join(dir,"accounts.sqlite")
  let db = openStore(file)
  t.after(()=>{db.close();rmSync(dir,{recursive:true})})
  let now=0
  let call=client(workspace(db,()=>now))
  assert.equal((await call("fixture",{...signup,role:"owner"})).status,400)
  const first = await call("fixture",signup)
  assert.equal(first.status,200)
  assert.equal((await call("fixture",{...signup,email:signup.email.toUpperCase()})).status,409)
  assert.equal(db.prepare("SELECT count(*) n FROM tenants").get()?.n,1)
  assert.equal((await call("me",undefined,first.data.token)).data.restaurant,"Snack Amal")
  db.close()
  db=openStore(file)
  call=client(workspace(db,()=>now))
  assert.equal((await call("me",undefined,first.data.token)).status,401)
  const login = await call("login",credentials)
  assert.equal(login.status,200)
  assert.equal((await call("logout",{},login.data.token)).status,200)
  assert.equal((await call("menu",undefined,login.data.token)).status,401)
  const again = await call("login",credentials)
  now+=24*3600000
  assert.equal((await call("report",undefined,again.data.token)).status,401)
  for(let i=0;i<5;i++) assert.equal((await call("login",{...credentials,password:"wrong-password"})).status,401)
  assert.equal((await call("login",credentials)).status,429)
  now+=16*60000
  assert.equal((await call("login",credentials)).status,200)
})

const staff = {name:"Yassine",email:"till@example.test",password:"sample-till-1234"}
test("owner-only cashier management and immediate revocation within one restaurant",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const call=client(workspace(db))
  const owner=(await call("fixture",signup)).data.token
  const other=(await call("fixture",{...signup,email:"other@example.test"})).data.token
  assert.equal((await call("staff",staff,owner)).status,200)
  const list=(await call("staff",undefined,owner)).data
  assert.equal(list.length,1)
  assert.doesNotMatch(JSON.stringify(list),/salt|password|digest/)
  const till=(await call("login",{email:staff.email,password:staff.password})).data.token
  assert.equal((await call("staff",staff,till)).status,403)
  assert.equal((await call("staff",undefined,till)).status,403)
  const change={id:list[0].id,enabled:false}
  assert.equal((await call("access",change,other)).status,404)
  assert.equal((await call("menu",undefined,till)).status,200)
  assert.equal((await call("access",change,owner)).status,200)
  assert.equal((await call("menu",undefined,till)).status,401)
  assert.equal((await call("login",{email:staff.email,password:staff.password})).status,401)
  assert.equal((await call("access",{...change,enabled:true},owner)).status,200)
  assert.equal((await call("menu",undefined,till)).status,401)
})

const product = {sku:"T",name:"Tacos",category:"Sandwichs",stock:5,price:3500,cost:1450,version:0,reason:"Opening"}
test("catalog edits are isolated, audited and versioned against sales",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const call=client(workspace(db))
  const owner=(await call("fixture",signup)).data.token
  const other=(await call("fixture",{...signup,email:"other@example.test"})).data.token
  await call("staff",staff,owner)
  const till=(await call("login",{email:staff.email,password:staff.password})).data.token
  assert.equal((await call("catalog",product,till)).status,403)
  assert.equal((await call("catalog",undefined,till)).status,403)
  for (const invalid of [{stock:-1},{cost:1.2},{reason:" "},{tenant:"other"}]) {
    assert.equal((await call("catalog",{...product,...invalid},owner)).status,400)
  }
  assert.equal((await call("catalog",product,owner)).status,200)
  assert.equal((await call("catalog",product,owner)).status,409)
  assert.deepEqual((await call("catalog",undefined,other)).data,[])
  const menu = (await call("menu",undefined,till)).data
  assert.equal(menu[0].category,"Sandwichs")
  assert.equal(menu[0].cost,undefined)
  const order = {ticketId:"one",lines:[{sku:"T",quantity:1,version:1}],tender:5000}
  assert.equal((await call("checkout",{...order,lines:[{sku:"T",quantity:1,version:42}]},till)).status,409)
  assert.equal((await call("checkout",order,till)).status,200)
  assert.equal((await call("catalog",{...product,version:1},owner)).status,409)
  const current=(await call("catalog",undefined,owner)).data[0]
  assert.equal(current.stock,4)
  assert.equal((await call("catalog",{...current,price:4500,cost:1800,stock:8,reason:"Delivery"},owner)).status,200)
  assert.equal((await call("checkout",order,till)).data.total,3500)
  assert.equal((await call("report",undefined,owner)).data.grossMargin,2050)
  assert.equal(db.prepare("SELECT count(*) n FROM changes WHERE kind='product'").get()?.n,2)
  assert.equal((await call("stock",undefined,till)).status,403)
  assert.deepEqual((await call("stock",undefined,other)).data,[])
  const stock=(await call("stock",undefined,owner)).data
  assert.deepEqual(stock.map((entry:{delta:number})=>entry.delta),[4,-1,5])
  assert.deepEqual(stock.map((entry:{balance:number})=>entry.balance),[8,4,5])
  assert.equal(stock[1].ticketId,"one")
})

test("owner tickets retain item snapshots and net cash after refund",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const call=client(workspace(db))
  const owner=(await call("fixture",signup)).data.token
  const other=(await call("fixture",{...signup,email:"other@example.test"})).data.token
  await call("staff",staff,owner)
  const till=(await call("login",{email:staff.email,password:staff.password})).data.token
  await call("catalog",product,owner)
  await call("checkout",{ticketId:"one",lines:[{sku:"T",quantity:2}],tender:10000},till)
  await call("actions",{ticketId:"one",eventId:"r",action:{kind:"refund",value:500,reason:"return"}},till)
  assert.equal((await call("tickets",undefined,till)).status,403)
  assert.deepEqual((await call("tickets",undefined,other)).data,[])
  const [ticket] = (await call("tickets",undefined,owner)).data
  assert.equal(ticket.operator,staff.name)
  assert.equal(ticket.receipt.items[0].quantity,2)
  assert.equal(ticket.cost,2900)
  assert.equal(ticket.cash,6500)
  assert.equal(ticket.events[0].reason,"return")
  assert.equal(ticket.margin,3600)
})

test("restaurant settings and revocation are scoped to the authenticated owner",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const call=client(workspace(db))
  const first=(await call("fixture",signup)).data.token
  const second=(await call("login",credentials)).data.token
  const other=(await call("fixture",{...signup,email:"other@example.test"})).data.token
  const sessions=(await call("sessions",undefined,first)).data
  assert.equal(sessions.length,2)
  assert.ok(!JSON.stringify(sessions).includes(second))
  const {id}=sessions.find((s:{current:boolean})=>!s.current)
  assert.equal((await call("revoke",{id},other)).status,404)
  assert.equal((await call("settings",{name:"Atlas",tenant:"other"},first)).status,400)
  assert.equal((await call("settings",{name:"Atlas"},first)).status,200)
  assert.equal((await call("me",undefined,second)).data.restaurant,"Atlas")
  assert.equal((await call("me",undefined,other)).data.restaurant,"Snack Amal")
  assert.equal((await call("revoke",{id},first)).status,200)
  assert.equal((await call("me",undefined,second)).status,401)
})

test("polling revision follows sales and refunds but excludes unrelated activity",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const call=client(workspace(db))
  const owner=(await call("fixture",signup)).data.token
  const other=(await call("fixture",{...signup,email:"other@example.test"})).data.token
  await call("staff",staff,owner)
  const till=(await call("login",{email:staff.email,password:staff.password})).data.token
  assert.equal((await call("revision",undefined,till)).status,403)
  const revision=async()=> (await call("revision",undefined,owner)).data.revision
  const before=await revision()
  await call("catalog",product,other)
  assert.equal(await revision(),before)
  await call("catalog",product,owner)
  const added=await revision()
  assert.notEqual(added,before)
  await call("checkout",{ticketId:"one",lines:[{sku:"T",quantity:1}],tender:5000},till)
  const paid=await revision()
  assert.notEqual(paid,added)
  await call("actions",{ticketId:"one",eventId:"refund",action:{kind:"refund",value:500,reason:"return"}},till)
  assert.notEqual(await revision(),paid)
})

test("cash journal uses the Casablanca posting day, operator and actual drawer delta",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const call=client(workspace(db))
  const owner=(await call("fixture",signup)).data.token
  const other=(await call("fixture",{...signup,email:"other@example.test"})).data.token
  await call("staff",staff,owner)
  const till=(await call("login",{email:staff.email,password:staff.password})).data.token
  await call("catalog",product,owner)
  const ticketId="daily"
  await call("checkout",{ticketId,lines:[{sku:"T",quantity:1}],tender:5000,discount:{value:300,reason:"Promo"}},till)
  await call("actions",{ticketId,eventId:"refund",action:{kind:"refund",value:500,reason:"Retour"}},owner)
  await call("actions",{ticketId,eventId:"cancel",action:{kind:"cancel",reason:"Erreur"}},till)
  await call("actions",{eventId:"drawer",action:{kind:"openDrawer",reason:"Comptage"}},till)
  db.exec(`UPDATE tickets SET at='2026-12-24T22:59:59.000Z';
    UPDATE audit SET event=json_set(event,'$.at',CASE WHEN id='discount:daily' THEN
    '2026-12-24T22:59:59.000Z' ELSE '2026-12-24T23:00:00.000Z' END)`)
  const read=(date:string,key=owner)=>call("cash?date="+date,undefined,key)
  assert.equal((await read("2026-12-24",till)).status,403)
  assert.equal((await read("2026-12-24",other)).data.entries.length,0)
  assert.equal((await read("2026-02-29")).status,400)
  assert.equal((await read("2026-12-24&tenant=other")).status,400)
  const first=(await read("2026-12-24")).data
  assert.equal(first.sales,3200)
  assert.equal(first.net,3200)
  assert.equal(first.entries.length,2)
  assert.equal(first.entries[0].operator,staff.name)
  const next=(await read("2026-12-25")).data
  assert.equal(next.sales,0)
  assert.equal(next.refunds,500)
  assert.equal(next.net,-500)
  assert.deepEqual(next.entries.map((e:{kind:string})=>e.kind),["openDrawer","cancel","refund"])
  assert.equal(next.entries[0].ticketId,null)
  assert.equal(next.entries[2].operator,signup.name)
  assert.equal(next.entries[2].ticketId,ticketId)
  assert.equal(next.entries[2].reason,"Retour")
  db.exec("UPDATE cash SET delta=1 WHERE movement='sale:daily'")
  assert.equal((await read("2026-12-24")).status,503)
  db.exec("DELETE FROM cash WHERE movement='action:refund'")
  assert.equal((await read("2026-12-25")).status,503)
})

test("owner count snapshots survive restart and retries without changing sales or closing the drawer",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"rm-count-"))
  const file=join(dir,"db.sqlite")
  let db=openStore(file)
  t.after(()=>{db.close();rmSync(dir,{recursive:true})})
  let call=client(workspace(db))
  let owner=(await call("fixture",signup)).data.token
  const other=(await call("fixture",{...signup,email:"other@example.test"})).data.token
  await call("staff",staff,owner)
  const till=(await call("login",{email:staff.email,password:staff.password})).data.token
  await call("catalog",product,owner)
  const order={ticketId:"day",lines:[{sku:"T",quantity:1}],tender:5000}
  await call("checkout",order,till)
  db.exec("UPDATE tickets SET at='2026-12-21T20:00:00.000Z'")
  const date="2026-12-21"
  const read=async (key=owner)=>(await call("cash?date="+date,undefined,key)).data
  const input={date,id:"count-1",revision:(await read()).revision,opening:500,counted:3850,note:"Vérifier rendu"}
  assert.equal((await call("cash",input,till)).status,403)
  for (const change of [{tenant:"bad"},{counted:-1},{opening:2.5},{expected:1},{note:" "},{id:""}]) {
    assert.equal((await call("cash",{...input,...change},owner)).status,400)
  }
  const save=await call("cash",input,owner)
  assert.equal(save.status,200)
  assert.equal(save.data.expected,4000)
  assert.equal(save.data.difference,-150)
  assert.deepEqual((await read(other)).checks,[])
  assert.equal((await call("cash",{...input,id:"second"},owner)).status,409)
  assert.equal((await call("cash",{...input,counted:4000},owner)).status,409)
  const before=await read()
  assert.equal(before.checks.length,1)
  assert.equal(before.checks[0].operator,signup.name)
  assert.equal(before.checks[0].note,input.note)
  assert.equal((await call("checkout",{...order,ticketId:"day2"},till)).status,200)
  db.exec("UPDATE tickets SET at='2026-12-21T21:00:00.000Z' WHERE id='day2'")
  assert.equal((await call("cash",{...input,id:"third",revision:before.revision},owner)).status,409)
  db.close()
  db=openStore(file)
  call=client(workspace(db))
  owner=(await call("login",credentials)).data.token
  assert.deepEqual(await call("cash",input,owner),save)
  const latest=await read()
  assert.equal(latest.net,7000)
  assert.equal(latest.checks.length,1)
  assert.equal(latest.checks[0].expected,4000)
  const balanced=await call("cash",{...input,id:"fourth",revision:latest.revision,counted:7500,note:""},owner)
  assert.equal(balanced.data.difference,0)
  assert.equal((await read()).checks.length,2)
  assert.equal((await call("report",undefined,owner)).data.cash,7000)
})

test("admins choose staff roles at creation without self-assignment or cross-restaurant access",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const call=client(workspace(db))
  const owner=(await call("fixture",signup)).data.token
  const other=(await call("fixture",{...signup,email:"elsewhere@example.test"})).data.token
  const admin={...staff,email:"admin@example.test",name:"Rania",role:"owner"}
  for (const role of ["manager",null,false,{},0]) {
    assert.equal((await call("staff",{...admin,role},owner)).status,400)
  }
  assert.equal((await call("staff",admin,owner)).status,200)
  const login=(email:string)=>call("login",{email,password:staff.password})
  const second=(await login(admin.email)).data.token
  assert.equal((await call("me",undefined,second)).data.role,"owner")
  assert.equal((await call("report",undefined,second)).status,200)
  assert.equal((await call("staff",{...staff,role:"cashier"},second)).status,200)
  const till=(await login(staff.email)).data.token
  assert.equal((await call("me",undefined,till)).data.role,"cashier")
  assert.equal((await call("login",{email:staff.email,password:staff.password,role:"owner"})).status,400)
  assert.equal((await call("staff",admin,till)).status,403)
  assert.equal((await call("report",undefined,till)).status,403)
  assert.deepEqual((await call("staff",undefined,other)).data,[])
  const list=(await call("staff",undefined,owner)).data
  assert.deepEqual(list.map((a:{role:string})=>a.role),["owner","cashier"])
  const target={id:list[0].id,enabled:false}
  const founder=db.prepare("SELECT id FROM accounts WHERE email=?").get(signup.email)!.id
  assert.equal((await call("access",{...target,id:founder},second)).status,404)
  assert.equal((await call("access",target,second)).status,404)
  assert.equal((await call("access",target,other)).status,404)
  assert.equal((await call("access",target,owner)).status,200)
  assert.equal((await call("me",undefined,second)).status,401)
  assert.equal((await login(admin.email)).status,401)
  assert.equal((await call("access",{...target,enabled:true},owner)).status,200)
  assert.equal((await call("me",undefined,second)).status,401)
  assert.equal((await login(admin.email)).status,200)
  const events=db.prepare("SELECT operator,json_extract(details,'$.role') role FROM changes WHERE kind='staff' AND reason='create' ORDER BY seq").all()
  assert.deepEqual(events.map(e=>[e.operator,e.role]),[[founder,"owner"],[target.id,"cashier"]])
})

test("blind shifts isolate counts, deduct expenses once, reject stale counts and require review",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const call=client(workspace(db))
  const owner=(await call("fixture",signup)).data.token
  const other=(await call("fixture",{...signup,email:"other@example.test"})).data.token
  await call("staff",staff,owner)
  const till=(await call("login",{email:staff.email,password:staff.password})).data.token
  await call("catalog",product,owner)
  const state=async (key=till)=>(await call("shift",undefined,key)).data
  const send=async (data:object,key=till)=>call("shift",{revision:(await state(key)).revision,...data},key)
  assert.equal((await state()).state,"new")
  assert.equal((await send({kind:"open",id:"1",value:500})).status,200)
  const before=(await state()).revision
  const order={ticketId:"t",lines:[{sku:"T",quantity:1}],tender:5000}
  await call("checkout",order,till)
  const refund={ticketId:"t",eventId:"r",action:{kind:"refund",value:300,reason:"Retour"}}
  await call("actions",refund,till)
  const expense={id:"2",kind:"expense",value:100,reason:"Glace",revision:(await state()).revision}
  for (const change of [{reason:" "},{value:0},{value:0.3},{value:-1},{expected:0}]) {
    assert.equal((await send({...expense,...change})).status,400)
  }
  assert.equal((await send(expense)).status,200)
  assert.equal((await send(expense)).status,200)
  assert.equal((await send({...expense,value:200})).status,409)
  const date=new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Casablanca",dateStyle:"short"}).format(new Date())
  const day=(await call("cash?date="+date,undefined,owner)).data
  assert.deepEqual([day.sales,day.refunds,day.expenses,day.net],[3500,300,100,3100])
  assert.equal((await call("report",undefined,owner)).data.grossMargin,1750)
  const close={id:"3",kind:"close",value:3450,revision:(await state()).revision}
  assert.equal((await send({...close,revision:before})).status,409)
  assert.equal((await send(close,other)).status,409)
  for (const key of [till,till]) assert.deepEqual((await send(close,key)).data,{ok:true})
  const blind=await state()
  assert.deepEqual(Object.keys(blind).sort(),["revision","state"])
  assert.equal(blind.state,"closed")
  assert.equal((await state(other)).state,"new")
  const admin=await state(owner)
  assert.equal(admin.state,"review")
  assert.equal(admin.history[0].difference,-150)
  assert.equal(admin.history[0].expected,3600)
  assert.equal((await call("checkout",order,till)).status,200)
  assert.equal((await call("actions",refund,till)).status,200)
  assert.equal((await call("checkout",{...order,ticketId:"new"},till)).status,409)
  assert.equal((await call("actions",{...refund,eventId:"new"},till)).status,409)
  const review={kind:"review",id:"4",reason:"Monnaie manquante"}
  assert.equal((await send(review)).status,403)
  assert.equal((await send({...review,reason:""},owner)).status,400)
  const open={kind:"open",id:"5",value:200}
  assert.equal((await send(open)).status,409)
  assert.equal((await send(review,owner)).status,200)
  assert.equal((await send(open)).status,200)
  assert.equal((await send({kind:"close",id:"6",value:200})).status,200)
  assert.equal((await state(owner)).state,"closed")
  assert.equal((await state(owner)).history[0].difference,0)
  assert.equal((await send(expense)).status,200)
  assert.equal((await state(owner)).history.length,6)
})

test("menu dishes can be repeated without stock, disabled by manager only, and reviewed by exact reference",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const call=client(workspace(db))
  const owner=(await call("fixture",signup)).data.token
  const other=(await call("fixture",{...signup,email:"other@example.test"})).data.token
  await call("staff",staff,owner)
  const till=(await call("login",{email:staff.email,password:staff.password})).data.token
  const dish={sku:"P",name:"Poulet",category:"Plats",price:3500,cost:1450,version:0,reason:"Carte"}
  assert.equal((await call("catalog",dish,till)).status,403)
  assert.equal((await call("catalog",dish,owner)).status,200)
  const [item]=(await call("menu",undefined,till)).data
  assert.equal(item.stock,null)
  assert.equal(item.available,true)
  assert.equal(item.cost,undefined)
  const order={ticketId:"test-order",lines:[{sku:"P",quantity:3,version:item.version}],tender:12000}
  const sale=await call("checkout",order,till)
  assert.equal(sale.data.total,10500)
  assert.equal(sale.data.items[0].quantity,3)
  assert.equal(sale.data.costs,undefined)
  assert.equal((await call("checkout",{...order,ticketId:"another"},till)).status,200)
  assert.deepEqual((await call("stock",undefined,owner)).data,[])
  assert.equal((await call("catalog",{...dish,available:false,cost:2000,version:item.version},owner)).status,200)
  assert.equal((await call("menu",undefined,till)).data[0].available,false)
  assert.equal((await call("checkout",{...order,ticketId:"new"},till)).status,409)
  assert.equal((await call("checkout",{...order,ticketId:"bad",lines:[{sku:"P",quantity:1}]},till)).status,409)
  assert.deepEqual((await call("checkout",order,till)).data,sale.data)
  assert.deepEqual((await call("tickets",undefined,owner)).data[0].costs,[4350])
  const ref={ticketId:order.ticketId}
  await call("actions",{...ref,eventId:"part",action:{kind:"refund",value:2500,reason:"Retour"}},till)
  assert.equal((await call("receipt",ref,other)).status,404)
  const receipt=(await call("receipt",ref,till)).data
  assert.equal(receipt.remaining,8000)
  assert.equal(receipt.refunded,2500)
  assert.doesNotMatch(JSON.stringify(receipt),/cost|margin|Retour|operator/i)
})

test("refills are additive, manager only, versioned and cannot change unlimited items",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const call=client(workspace(db))
  const owner=(await call("fixture",signup)).data.token
  await call("staff",staff,owner)
  const till=(await call("login",{email:staff.email,password:staff.password})).data.token
  await call("catalog",product,owner)
  const refill={sku:"T",quantity:4,version:1,reason:"Delivery"}
  assert.equal((await call("refill",refill,till)).status,403)
  assert.equal((await call("insights",undefined,till)).status,403)
  assert.equal((await call("refill",refill,owner)).data.stock,9)
  assert.equal((await call("refill",refill,owner)).status,409)
  assert.equal((await call("catalog",{...product,stock:null,version:2},owner)).status,200)
  assert.equal((await call("refill",{...refill,version:3},owner)).status,409)
})
