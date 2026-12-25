import test from "node:test"
import assert from "node:assert/strict"
import {execFileSync} from "node:child_process"
import {mkdtempSync,writeFileSync,rmSync} from "node:fs"
import {join} from "node:path"
import {tmpdir} from "node:os"
import {application} from "./provision.ts"
import {openStore} from "../src/store.ts"

test("pilot stays single-site, anonymous, French MAD with simple costs and trusted local provisioning",async t=>{
  const folder=mkdtempSync(join(tmpdir(),"rm-pilot-"))
  const file=join(folder,"pilot.sqlite"),config=join(folder,"fixture.json")
  const db=openStore(file)
  t.after(()=>{db.close();rmSync(folder,{recursive:true,force:true})})
  const handle=application(db)
  const html=await (await handle(new Request("http://localhost/"))).text()
  assert.match(html,/<html lang="fr">/)
  assert.match(html,/Espèces reçues \(MAD\)/)
  assert.doesNotMatch(html,/Fournisseurs|Fidélité|Salaire|Fiche client/)
  async function api(path:string,token="",body?:object,status=200) {
    const result=await handle(new Request("http://localhost/api/"+path,{method:body?"POST":"GET",
      headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(body)}))
    assert.equal(result.status,status,path)
    return result.json()
  }
  const password="sample-only-1234"
  const owner=(await api("fixture","",{name:"Sara",restaurant:"Atlas",email:"sara@example.test",password})).token
  const tenant=(await api("me",owner)).restaurantId
  writeFileSync(config,JSON.stringify({tenant,operator:"Operator",reason:"Exercise",plan:"Pilot",
    plans:[{name:"Pilot",staff:1,products:1}],id:"test",previous:0}))
  for (let i=0;i<2;i++) {
    const result=execFileSync(process.execPath,["scripts/plans.ts",file,config],{stdio:"pipe"})
    assert.deepEqual(JSON.parse(String(result)),{revision:1})
  }
  assert.throws(()=>db.exec("UPDATE subscription_events SET products=999"),/Immutable/)
  assert.throws(()=>db.exec("DELETE FROM subscription_events"),/Immutable/)
  const login={email:"till@example.test",password}
  await api("staff",owner,{...login,role:"cashier",name:"Ali"})
  const till=(await api("login","",login)).token
  await api("catalog",owner,{sku:"T",name:"Tacos",category:"Snack",price:3500,cost:1450,stock:2,version:0,reason:"Initial"})
  const sale={ticketId:"pilot",lines:[{sku:"T",quantity:2}],tender:10000,
    preparation:{channel:"dineIn",note:"Bien cuit",without:"sel",extras:[]}}
  for (const extra of [{customer:"Example"},{branch:"elsewhere"},{supplier:"Test"},{cost:0},
    {preparation:{...sale.preparation,price:0}},{preparation:{...sale.preparation,channel:"delivery"}}]) {
    await api("checkout",till,{...sale,...extra},400)
  }
  for (const path of ["suppliers","customers","branches","support"]) await api(path,owner,undefined,404)
  const receipt=await api("checkout",till,sale)
  assert.doesNotMatch(JSON.stringify(receipt),/cost|margin|customer|revenue/i)
  assert.equal(receipt.change,3000)
  const [ticket]=await api("tickets",owner)
  assert.deepEqual(ticket.receipt.preparation,sale.preparation)
  assert.deepEqual([ticket.cash,ticket.cost,ticket.margin],[7000,2900,4100])
  assert.equal((await api("plan",owner)).usage.staff,1)
  assert.equal(db.prepare("SELECT count(*) n FROM restaurants").get()!.n,1)
})
