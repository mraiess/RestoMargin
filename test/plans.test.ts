import test from "node:test"
import assert from "node:assert/strict"
import {workspace} from "./provision.ts"
import {openStore} from "../src/store.ts"
import {assignPlan} from "../src/plans.ts"

test("operator-only tier changes have an independent audit and never stop existing service",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const handle=workspace(db)
  async function call(path:string,token="",body?:object,status=200) {
    const res=await handle(new Request("http://localhost/api/"+path,{method:body?"POST":"GET",
      headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)}))
    assert.equal(res.status,status,path)
    return res.json()
  }
  const login={email:"owner@example.test",password:"synthetic-example",restaurant:"Atlas",name:"Sarah"}
  const owner=(await call("fixture","",login)).token
  const other=(await call("fixture","",{...login,email:"elsewhere@example.test"})).token
  const tenant=(await call("me",owner)).restaurantId
  const staff={email:"staff@example.test",password:login.password}
  await call("staff",owner,{...staff,name:"Ali"})
  await call("staff",owner,{...staff,email:"support@example.test",name:"Support",role:"support"},400)
  const till=(await call("login","",staff)).token
  const product={sku:"T",name:"Tacos",category:"Menu",cost:1450,price:3500,stock:4,version:0,reason:"Initial"}
  await call("catalog",owner,product)
  const config={tenant,operator:"Pilot",reason:"Test",plan:"Petit",previous:0,id:"one",plans:[
    {name:"Petit",staff:1,products:1},{name:"Grand",staff:2,products:2}
  ]}
  await call("plan",owner,config,405)
  await call("plan",till,undefined,403)
  assert.throws(()=>assignPlan(db,{...config,tenant:"missing"}),/Invalid/)
  assert.throws(()=>assignPlan(db,{...config,plan:"missing"}),/Invalid/)
  assert.throws(()=>assignPlan(db,{...config,plans:[{name:"Petit",staff:1.5,products:1}]}),/Invalid/)
  assert.throws(()=>assignPlan(db,{...config,price:99}),/Invalid/)
  assert.equal(assignPlan(db,config).revision,1)
  assert.equal(assignPlan(db,config).revision,1)
  assert.throws(()=>assignPlan(db,{...config,id:"b"}),/conflict/)
  assert.throws(()=>assignPlan(db,{...config,plan:"Grand"}),/conflict/)
  assert.deepEqual((await call("plan",owner)).limits,config.plans[0])
  assert.equal((await call("plan",other)).limits,null)
  assert.doesNotMatch(JSON.stringify(await call("me",till)),/Petit|Grand|quota|plan|cost|revenue/)
  const second={...staff,email:"two@example.test",name:"Rania",role:"owner"}
  await call("staff",owner,second,422)
  await call("catalog",owner,{...product,sku:"F"},422)
  await call("catalog",other,{...product,sku:"F"})
  assignPlan(db,{...config,id:"two",previous:1,plan:"Grand"})
  await call("staff",owner,second)
  const member=(await call("staff",owner)).find((r:{name:string})=>r.name==="Rania")
  await call("catalog",owner,{...product,sku:"F"})
  assignPlan(db,{...config,id:"three",previous:2})
  await call("access",owner,{id:member.id,enabled:false})
  await call("access",owner,{id:member.id,enabled:true},422)
  assert.equal((await call("catalog",owner)).length,2)
  await call("catalog",owner,{...product,version:1,stock:3,reason:"Correction"})
  assert.equal(db.prepare("SELECT count(*) n FROM subscription_events").get()!.n,3)
  for (const table of ["cash","audit","stream","tickets"]) assert.equal(db.prepare("SELECT count(*) n FROM "+table).get()!.n,0)
  const order={ticketId:"T-1",lines:[{sku:"T",quantity:1}],tender:5000}
  for (let i=0;i<2;i++) assert.equal((await call("checkout",till,order)).total,3500)
  assert.equal((await call("report",owner)).cash,3500)
  assert.equal(db.prepare("SELECT count(*) n FROM subscription_events").get()!.n,3)
})
