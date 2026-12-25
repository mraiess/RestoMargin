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
