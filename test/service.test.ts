import test from "node:test"
import assert from "node:assert/strict"
import {openStore,sell,record} from "../src/store.ts"
import {casablanca} from "../src/calendar.ts"
import {workspace} from "../src/workspace.ts"
import {seed,session,order} from "./fixtures.ts"
function setup(){
  const db=openStore(":memory:")
  seed(db)
  db.exec("INSERT INTO restaurants(tenant,name) VALUES ('a','Atlas'),('b','Medina')")
  const handle=workspace(db)
  async function call(path:string,token="",body?:object,status=200){
    const res=await handle(new Request("http://localhost/api/"+path,{method:body?"POST":"GET",
      headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)}))
    assert.equal(res.status,status,path)
    return res.json()
  }
  return {db,call}
}
test("only paid sales enter prep, scoped display access, versioned handoff and private tracking",async t=>{
  const {db,call}=setup()
  t.after(()=>db.close())
  const till=(await call("preview","",{role:"cashier"})).token
  const other=(await call("preview","",{role:"owner"})).token
  const cook=(await call("screens",till,{scope:"kitchen"})).token
  const display=(await call("screens",cook,{scope:"pickup"})).token
  const board=()=>call("board",cook)
  const second=(await call("screens",other,{scope:"kitchen"})).token
  for(const token of [cook,display]){
    await call("report",token,undefined,401)
    await call("menu",token,undefined,401)
  }
  await call("screens",display,{scope:"kitchen"},403)
  const preparation={channel:"takeaway",note:"Separate",extras:["A02"],without:"Onions"}
  const id="example"
  await call("orders",till,{ticketId:id,version:0,lines:[["A02",1]],preparation,discount:"",reason:""})
  const sale={ticketId:id,orderVersion:1,lines:[{sku:"A02",quantity:1}],tender:2000,preparation}
  await call("checkout",till,{...sale,tender:0},400)
  assert.equal((await board()).orders.length,0)
  const paid=await call("checkout",till,sale)
  assert.deepEqual(await call("checkout",till,sale),paid)
  assert.equal((await call("board",second)).orders.length,0)
  const {orders,local,now}=await board()
  assert.equal(local,casablanca(new Date(now).toISOString()))
  assert.equal(orders.length,1)
  assert.equal(orders[0].note,"Separate")
  assert.equal(orders[0].items[0].extra,true)
  assert.doesNotMatch(JSON.stringify(orders),/tracking|margin|total|price|cost|example/i)
  const change={number:paid.number,version:1,action:"advance"}
  await call("board",display,change,403)
  await call("board",cook,change)
  await call("board",cook,change,409)
  assert.deepEqual((await call("board",display)).orders,[{number:paid.number,stage:1}])
  await call("board",cook,{...change,version:2,action:"item",index:0})
  assert.deepEqual((await board()).orders[0].done,[0])
  await call("board",cook,{...change,version:3})
  assert.equal((await call("track",paid.tracking)).stage,2)
  await call("board",cook,{...change,version:4})
  assert.equal((await board()).orders.length,0)
  assert.equal((await call("track",paid.tracking)).stage,3)
  await call("board",cook,{...change,version:5,action:"undo"})
  await call("actions",till,{eventId:"refund",ticketId:id,action:{kind:"refund",value:1400,reason:"Test"}})
  assert.equal((await board()).orders.length,1)
  await call("actions",till,{eventId:"cancel",ticketId:id,action:{kind:"cancel",reason:"Test"}})
  assert.equal((await board()).orders.length,0)
  assert.equal((await call("track",paid.tracking)).stage,4)
  await call("board",cook,{...change,version:6,action:"undo"},409)
  const next=await call("checkout",till,{...sale,ticketId:"collected",orderVersion:undefined})
  for(let i=1;i<=3;i++) await call("board",cook,{number:next.number,version:i,action:"advance"})
  await call("actions",till,{eventId:"late",ticketId:"collected",action:{kind:"cancel",reason:"Late correction"}})
  await call("board",cook,{number:next.number,version:4,action:"undo"},409)
  assert.equal((await board()).orders.length,0)
  await call("logout",till,{})
  await call("board",cook,undefined,401)
  await call("board",display,undefined,401)
})
test("customer link reveals a single number and expires without depending on a session",async t=>{
  const {db,call}=setup()
  t.after(()=>db.close())
  sell(db,session,order)
  const key=String(db.prepare("SELECT tracking FROM kitchen").get()!.tracking)
  assert.deepEqual(await call("track",key),{name:"Atlas",number:1,stage:0})
  record(db,session,"cancel",{kind:"cancel",reason:"Error"},order.ticketId)
  assert.equal((await call("track",key)).stage,4)
  db.exec("UPDATE kitchen SET expires=0")
  await call("track",key,undefined,404)
})

import {saveProduct,catalog,menu} from "../src/catalog.ts"
import {tickets} from "../src/report.ts"
const owner={tenant:"a",user:"boss"}
const fries={sku:"F",category:"Food",name:"Fries",stock:3,cost:300,price:1200,version:0,reason:"Opening"}
test("combo price, live component stock, combined demand, prep, retry and frozen costs",t=>{
  const {db}=setup()
  t.after(()=>db.close())
  saveProduct(db,owner,fries)
  const combo={...fries,sku:"C",name:"Meal",price:4700,cost:0,stock:null,parts:[{sku:"T",quantity:1},{sku:"F",quantity:2}]}
  assert.throws(()=>saveProduct(db,session,combo),/Forbidden/)
  saveProduct(db,owner,combo)
  assert.throws(()=>saveProduct(db,owner,{...fries,version:1,cost:Number.MAX_SAFE_INTEGER}),/Invalid/)
  const list=()=>menu(db,"a")
  const current=()=>list().find(p=>p.sku==="C")!
  assert.equal(current().stock,1)
  assert.doesNotMatch(JSON.stringify(list()),/cost|margin/i)
  assert.throws(()=>saveProduct(db,owner,{...combo,sku:"D",parts:[{sku:"C",quantity:2}]}),/Invalid/)
  const sale={...order,lines:[{sku:"C",quantity:1,version:current().version},{sku:"F",quantity:1}],tender:6000}
  assert.throws(()=>sell(db,session,{...sale,lines:[...sale.lines,{sku:"F",quantity:1}]}),/Insufficient/)
  assert.equal(current().stock,1)
  assert.equal(sell(db,session,sale).total,5900)
  assert.equal(sell(db,session,sale).total,5900)
  assert.equal(current().stock,0)
  assert.equal(list().find(p=>p.sku==="F")!.stock,0)
  const item=tickets(db,owner)[0]
  assert.deepEqual(item.costs,[2050,300])
  assert.equal(item.margin,3550)
  const pos=db.prepare("SELECT snapshot FROM tickets").get()!
  assert.equal(JSON.parse(String(pos.snapshot)).prepItems.find((p:{name:string})=>p.name==="Tacos").quantity,1)
  saveProduct(db,owner,{...fries,version:2,cost:600})
  assert.equal((catalog(db,owner) as {sku:string,cost:number}[]).find(p=>p.sku==="C")!.cost,2650)
  assert.equal(tickets(db,owner)[0].cost,2350)
})

test("waste uses frozen item cost, updates counted stock once, and never posts cash",async t=>{
  const {db,call}=setup()
  t.after(()=>db.close())
  const boss=(await call("preview","",{role:"owner"})).token
  const till=(await call("preview","",{role:"cashier"})).token
  const find=async (sku:string)=>(await call("catalog",boss)).find((p:{sku:string})=>p.sku===sku)
  const before=await find("A03")
  const entry={sku:before.sku,id:"w1",quantity:2,version:before.version,reason:"Spill"}
  await call("waste",till,entry,403)
  const report=await call("report",boss)
  await call("waste",boss,{...entry,quantity:before.stock+1},409)
  const saved=await call("waste",boss,entry)
  assert.equal(saved.value,before.cost*2)
  assert.deepEqual(await call("waste",boss,entry),saved)
  await call("waste",boss,{...entry,quantity:1},409)
  assert.equal((await find("A03")).stock,before.stock-2)
  const dish=await find("A01")
  await call("waste",boss,{...entry,id:"w2",sku:dish.sku,version:dish.version})
  assert.equal((await find("A01")).stock,null)
  const losses=(await call("insights",boss)).waste
  assert.equal(losses.length,2)
  assert.equal((await call("report",boss)).cash,report.cash)
})

test("single-use screen pairing expires and cannot give a display more access",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  let clock=Date.now()
  const handle=workspace(db,()=>clock)
  async function call(path:string,token:string,body?:object,status=200){
    const r=await handle(new Request("http://localhost/api/"+path,{method:body?"POST":"GET",headers:{
      Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)}))
    assert.equal(r.status,status,path)
    return r.json()
  }
  const staff=(await call("preview","",{role:"cashier"})).token
  const pair=async()=> (await call("pair",staff,{scope:"pickup"})).code
  const code=await pair()
  const display=(await call("claim",code,{scope:"pickup"})).token
  await call("claim",code,{scope:"pickup"},401)
  await call("board",display)
  await call("board",display,{action:"advance"},403)
  await call("pair",display,{scope:"kitchen"},403)
  const expired=await pair()
  await call("claim",expired,{scope:"kitchen"},401)
  clock+=91000
  await call("claim",expired,{scope:"pickup"},401)
  await call("logout",staff,{})
  await call("board",display,undefined,401)
})

test("manager waste and refill update the cashier meal and prep uses the components paid for",async t=>{
  const {createAccount}=await import("../src/accounts.ts")
  const {db,call}=setup()
  t.after(()=>db.close())
  const password="temporary-only"
  const boss=await createAccount(db,{restaurant:"Site",name:"Owner",email:"owner@example.test",password})
  const cashier=await createAccount(db,{name:"Caisse",email:"staff@example.test",password},boss)
  const login=async(email:string)=>(await call("login","",{email,password})).token
  const a=await login("owner@example.test"),b=await login("staff@example.test")
  const k=(await call("screens",b,{scope:"kitchen"})).token
  await call("catalog",a,{...fries,stock:2})
  await call("catalog",a,{...fries,sku:"T",name:"Tacos",cost:1450,price:3500,stock:null})
  const combo={...fries,sku:"C",name:"Midi",price:4500,stock:null,parts:[{sku:"T",quantity:1},{sku:"F",quantity:1}]}
  await call("catalog",b,combo,403)
  await call("catalog",a,combo)
  const meal=async()=>(await call("menu",b)).find((p:{sku:string})=>p.sku==="C")
  const first=await meal()
  assert.equal(first.stock,2)
  assert.equal(first.cost,undefined)
  const draft={ticketId:"meal",lines:[{sku:"C",quantity:2,version:first.version}],tender:9000}
  await call("waste",a,{id:"drop",sku:"F",quantity:1,version:1,reason:"Spill"})
  assert.equal((await meal()).stock,1)
  await call("checkout",b,draft,409)
  assert.deepEqual((await call("board",k)).orders,[])
  await call("refill",a,{sku:"F",quantity:1,version:2,reason:"Refill"})
  draft.lines[0].version=(await meal()).version
  const paid=await call("checkout",b,draft)
  assert.equal(paid.items.length,1)
  assert.equal((await meal()).stock,0)
  assert.equal((await call("report",a)).grossMargin,5500)
  const {orders}=await call("board",k)
  assert.deepEqual(orders[0].items.map((p:{name:string,quantity:number})=>[p.name,p.quantity]),[["Tacos",2],["Fries",2]])
  await call("access",a,{id:cashier.user,enabled:false})
  await call("board",k,undefined,401)
  assert.equal((await call("track",paid.tracking)).stage,0)
})

test("counter only mirrors its originating cashier, clears on hold and never posts payment",async t=>{
  const {db,call}=setup()
  t.after(()=>db.close())
  const till=(await call("preview","",{role:"cashier"})).token
  const other=(await call("preview","",{role:"cashier"})).token
  const counter=(await call("screens",till,{scope:"counter"})).token
  const second=(await call("screens",other,{scope:"counter"})).token
  const version=(await call("menu",till)).find((p:{sku:string})=>p.sku==="A01").version
  const basket={lines:[["A01",2,version]],discount:100,tender:8000,without:"Oil",extras:[],channel:"takeaway"}
  const view={revision:1,basket}
  await call("mirror",till,view)
  const data=await call("board",counter)
  assert.equal(data.bill.total,6900)
  assert.equal(data.bill.change,1100)
  assert.equal(data.bill.without,"Oil")
  assert.doesNotMatch(JSON.stringify(data),/cost|A01|margin|operator|ticketId/i)
  assert.equal((await call("board",second)).bill,null)
  await call("mirror",counter,view,403)
  await call("board",counter,{action:"advance"},403)
  await call("board",counter,{action:"confirm",revision:1})
  assert.equal((await call("mirror",till,view)).confirmed,true)
  await call("mirror",till,{revision:1,basket:{...basket,tender:9000}},409)
  await call("mirror",till,{revision:2,basket:{...basket,lines:[["A01",2,version+1]]}},409)
  assert.equal((await call("board",counter)).bill,null)
  await call("board",counter,{action:"confirm",revision:1},403)
  await call("mirror",till,{revision:2,basket:null})
  await call("mirror",till,view,409)
  assert.equal((await call("board",counter)).bill,null)
  await call("logout",till,{})
  await call("board",counter,undefined,401)
})

import {estimate} from "../src/counter.ts"
test("wait range needs local evidence, reflects load and excludes cancelled or old tickets",t=>{
  const {db}=setup()
  t.after(()=>db.close())
  const now=Date.now()
  db.exec("UPDATE menu SET stock=20")
  for(let n=0;n<10;n++){
    sell(db,session,{...order,ticketId:"time"+n})
    const start=now-(11-n)*3600000
    db.prepare("UPDATE tickets SET at=? WHERE id=?").run(new Date(start).toISOString(),"time"+n)
    db.prepare("UPDATE kitchen SET stage=3,ready=? WHERE ticket=?").run(new Date(start+300000).toISOString(),"time"+n)
    if(n===3) assert.equal(estimate(db,"a",now),undefined)
  }
  assert.deepEqual(estimate(db,"a",now),{low:5,high:6})
  assert.deepEqual(JSON.parse(String(db.prepare("SELECT forecast FROM kitchen WHERE ticket='time9'").get()?.forecast)),{low:5,high:6})
  assert.equal(estimate(db,"b",now),undefined)
  assert.equal(estimate(db,"a",now+32*86400000),undefined)
  db.exec("UPDATE kitchen SET stage=0 WHERE number>7")
  assert.equal(estimate(db,"a",now),undefined)
  assert.ok(estimate(db,"a",now,"time7")===undefined) // already past the predicted window
  db.exec("UPDATE kitchen SET stage=3")
  db.exec("UPDATE kitchen SET stage=4 WHERE number>4")
  assert.equal(estimate(db,"a",now),undefined)
})

test("only kitchen staff signal a rush and suppress estimates until they clear it",async t=>{
  const {db,call}=setup()
  t.after(()=>db.close())
  const till=(await call("preview","",{role:"cashier"})).token
  const cook=(await call("screens",till,{scope:"kitchen"})).token
  const guest=(await call("screens",till,{scope:"pickup"})).token
  await call("board",guest,{action:"load",busy:true},403)
  await call("board",cook,{action:"load",busy:true})
  assert.equal((await call("me",till)).busy,true)
  assert.equal((await call("me",till)).wait,undefined)
  assert.equal((await call("board",cook)).busy,true)
  await call("board",cook,{action:"load",busy:false})
  assert.equal((await call("me",till)).busy,false)
})
