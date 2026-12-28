import test from "node:test"
import assert from "node:assert/strict"
import {workspace} from "../src/workspace.ts"
import {openStore} from "../src/store.ts"
import {bootstrap} from "../src/platform.ts"

test("only platform creates restaurants, switches explicitly, audits actions and revokes access",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const handle=workspace(db)
  async function call(path:string,token="",body?:object,status=200) {
    const res=await handle(new Request("http://localhost/api/"+path,{method:body?"POST":"GET",
      headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)}))
    assert.equal(res.status,status,path)
    return res.json()
  }
  const password="example-password"
  const root={email:"platform@example.test",password}
  const owner={email:"owner@example.test",password}
  const data={...owner,restaurant:"Atlas",name:"Sara"}
  await call("signup","",data,403)
  await call("preview","",{role:"superadmin"},400)
  await bootstrap(db,root.email,password)
  await assert.rejects(bootstrap(db,owner.email,password))
  const key=(await call("login","",root)).token
  assert.equal((await call("me",key)).role,"superadmin")
  await call("report",key,undefined,403)
  await call("restaurants",key,{...data,...root},409)
  const {tenant}=await call("restaurants",key,data)
  const admin=(await call("login","",owner)).token
  await call("restaurants",admin,data,403)
  await call("manage",admin,{tenant},403)
  const tier={tenant,name:"Standard",staff:3,products:42,reason:"Pilote",previous:0,id:"test"}
  await call("platform-plan",admin,tier,403)
  await call("platform-plan",key,tier)
  assert.equal((await call("plan",admin)).limits.products,42)
  const staff={email:"cash@example.test",password}
  await call("staff",admin,{...staff,name:"Ali",role:"cashier"})
  const cashier=(await call("login","",staff)).token
  await call("restaurants",cashier,undefined,403)
  for(const token of [admin,cashier]) await call("monitor",token,undefined,403)
  const info=await call("monitor",key)
  assert.equal(info.runtime,process.version)
  assert.equal(info.schema,18)
  assert.match(info.build,/^[0-9a-f]{12}$/)
  assert.equal(info.backup,null)
  assert.equal(info.sync,null)
  assert.deepEqual(info.activity,[{tenant,lastSale:null,sessions:2}])
  assert.doesNotMatch(JSON.stringify(info),/example.test|secret|token|password|cost|revenue|margin/i)
  await call("staff",admin,{...root,name:"Admin",role:"superadmin"},400)
  assert.equal((await call("restaurants",key))[0].cashiers,1)
  const scoped=(await call("manage",key,{tenant})).token
  await call("restaurants",key,undefined,401)
  await call("settings",scoped,{name:"Atlas II"})
  const back=(await call("platform-return",scoped,{})).token
  await call("staff",scoped,undefined,401)
  await call("restaurant-access",back,{tenant,enabled:false})
  await call("me",admin,undefined,401)
  await call("menu",cashier,undefined,401)
  await call("login","",owner,401)
  await call("restaurant-access",back,{tenant,enabled:true})
  await call("login","",owner)
  assert.equal(db.prepare("SELECT count(*) n FROM platform_log").get()!.n,4)
})

test("only a primary owner can see explicitly granted aggregates and revocation removes them",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const handle=workspace(db)
  async function call(path:string,token="",body?:object,status=200){
    const res=await handle(new Request("http://localhost/api/"+path,{method:body?"POST":"GET",headers:{
      Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)}))
    assert.equal(res.status,status,path)
    return res.json()
  }
  const password="testing-password",email="platform@example.test"
  await bootstrap(db,email,password)
  const login=async(email:string)=>(await call("login","",{email,password})).token
  const root=await login(email)
  const create=async(name:string)=>(await call("restaurants",root,{name,restaurant:name,email:name+"@example.test",password})).tenant
  const home=await create("Atlas"),target=await create("Medina")
  const owner=await login("Atlas@example.test"),other=await login("Medina@example.test")
  await call("staff",owner,{name:"Admin",email:"manager@example.test",password,role:"owner"})
  const manager=await login("manager@example.test")
  const access={home,target,enabled:true}
  const links=async(token:string)=>(await call("insights",token)).comparisons
  assert.deepEqual(await links(owner),[])
  await call("comparison-access",owner,access,403)
  const before=(await call("revision",owner)).revision
  await call("comparison-access",root,access)
  assert.notEqual((await call("revision",owner)).revision,before)
  await call("catalog",other,{sku:"F",name:"Private dish",category:"Food",cost:1000,price:2500,version:0,reason:"Initial"})
  await call("checkout",other,{ticketId:"private-id",lines:[{sku:"F",quantity:2}],tender:5000})
  await call("actions",other,{eventId:"r",ticketId:"private-id",action:{kind:"refund",reason:"Private reason",value:500}})
  const data=await links(owner)
  assert.equal(data.length,1)
  assert.equal(data[0].days[0].cash,4500)
  assert.equal(data[0].days[0].margin,2500)
  assert.doesNotMatch(JSON.stringify(data),/Private|private-id|@example/)
  assert.deepEqual(await links(manager),[])
  assert.deepEqual(await links(other),[])
  assert.deepEqual(await call("tickets",owner),[])
  await call("restaurant-access",root,{tenant:target,enabled:false})
  assert.deepEqual(await links(owner),[])
  await call("restaurant-access",root,{tenant:target,enabled:true})
  await call("comparison-access",root,{...access,enabled:false})
  assert.deepEqual(await links(owner),[])
  assert.equal(db.prepare("SELECT count(*) n FROM platform_log WHERE action LIKE 'comparison%'").get()!.n,2)
})
