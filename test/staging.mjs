import test from "node:test"
import assert from "node:assert/strict"
import {execFileSync,spawn} from "node:child_process"
import {once} from "node:events"
import {createServer} from "node:net"
import {request} from "node:https"
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs"
import {join,resolve} from "node:path"
import {tmpdir} from "node:os"

test("offline bundle boots with verified HTTPS, resumes, restores and reconciles",{timeout:30000},async t=>{
  const root=mkdtempSync(join(tmpdir(),"rm-drill-"))
  let child
  async function stop() {
    if (child && child.exitCode===null && !child.signalCode) {
      child.kill()
      await once(child,"exit")
    }
  }
  t.after(async()=>{await stop();rmSync(root,{recursive:true,force:true})})
  const key=join(root,"key"),cert=join(root,"cert")
  execFileSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-days","1","-subj","/CN=localhost",
    "-addext","subjectAltName=IP:127.0.0.1","-keyout",key,"-out",cert],{stdio:"ignore"})
  const ca=readFileSync(cert)
  const reserve=createServer().listen(0,"127.0.0.1")
  await once(reserve,"listening")
  const port=reserve.address().port
  reserve.close()
  await once(reserve,"close")
  const env={RM_PORT:String(port),RM_TLS_KEY:key,RM_TLS_CERT:cert}
  const [source,restore]=["source","restored"].map(name=>{
    const cwd=join(root,name)
    mkdirSync(cwd)
    execFileSync("tar",["-xzf",resolve("dist/restomargin-offline.tar.gz")],{cwd})
    return cwd
  })
  assert.throws(()=>execFileSync(process.execPath,["scripts/serve.ts"],{cwd:source,env:{RM_TLS_KEY:key},stdio:"pipe"}),/Both TLS/)
  async function boot(cwd) {
    child=spawn(process.execPath,["scripts/serve.ts"],{cwd,env,stdio:["ignore","pipe","inherit"]})
    const [output]=await once(child.stdout,"data",{signal:AbortSignal.timeout(5000)})
    assert.match(String(output),/https:\/\/127.0.0.1/)
    assert.deepEqual(await call("/health"),{ok:true})
  }
  function call(path,body,token="",status=200) {
    return new Promise((resolve,reject)=>{
      const req=request({hostname:"127.0.0.1",port,path,ca,agent:false,method:body?"POST":"GET",
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+token}},res=>{
        let data=""
        res.on("data",chunk=>{data+=chunk})
        res.on("end",()=>{
          try {
            assert.equal(res.statusCode,status,path+" returned "+res.statusCode)
            resolve(JSON.parse(data))
          } catch(error) {reject(error)}
        })
      })
      req.on("error",reject)
      req.end(JSON.stringify(body))
    })
  }
  await boot(source)
  const owner={email:"owner@example.test",password:"only-a-test-123"}
  const staff={email:"staff@example.test",password:"only-a-test-456"}
  const rootAccount={email:"root@example.test",password:"only-a-test-root"}
  execFileSync(process.execPath,["scripts/superadmin.ts",rootAccount.email],{cwd:source,input:rootAccount.password,stdio:"pipe"})
  const platform=(await call("/api/login",rootAccount)).token
  await call("/api/restaurants",{...owner,restaurant:"Exercice",name:"Admin"},platform)
  const admin=(await call("/api/login",owner)).token
  await call("/api/staff",{...staff,name:"Caisse"},admin)
  await call("/api/catalog",{sku:"T",name:"Tacos",category:"Plat",stock:3,cost:1450,price:3500,version:0,reason:"Test"},admin)
  const cashier=(await call("/api/login",staff)).token
  await call("/api/ingredient",{name:"Cheddar",unit:"g",units:100,mode:"set",reason:"Delivery",version:0},admin)
  await call("/api/recipe",{sku:"T",version:1,parts:[{name:"Cheddar",amount:20}]},admin)
  const brand={accent:"clay",logo:"",footer:"Merci"}
  await call("/api/preferences",{...brand,rules:[],version:0},admin)
  const sale={ticketId:"demo",lines:[{sku:"T",quantity:2,version:2}],tender:10000}
  const refund={ticketId:"demo",eventId:"r",action:{kind:"refund",value:500,reason:"Test"}}
  const receipt=await call("/api/checkout",sale,cashier)
  const kitchen=(await call("/api/screens",{scope:"kitchen"},cashier)).token
  await call("/api/board",{number:receipt.number,version:1,action:"advance"},kitchen)
  await call("/api/board",{number:receipt.number,version:2,action:"item",index:0},kitchen)
  await call("/api/actions",refund,cashier)
  const tenant=(await call("/api/me",undefined,admin)).restaurantId
  const planFile=join(root,"plan.json")
  writeFileSync(planFile,JSON.stringify({tenant,operator:"QA",reason:"Drill",id:"one",previous:0,plan:"Pilot",
    plans:[{name:"Pilot",staff:1,products:1}]}))
  execFileSync(process.execPath,["scripts/plans.ts","restaurants.sqlite",planFile],{cwd:source,env:{},stdio:"pipe"})
  const expense={kind:"expense",id:"expense",value:200,reason:"Glace",revision:(await call("/api/shift",undefined,cashier)).revision}
  await call("/api/shift",expense,cashier)
  const close={kind:"close",id:"close",value:6200,revision:(await call("/api/shift",undefined,cashier)).revision}
  await call("/api/shift",close,cashier)
  const backup=join(root,"backup.sqlite")
  function copy(cwd,from,to) {
    execFileSync(process.execPath,["scripts/snapshot.ts",from,to],{cwd,env:{},stdio:"pipe"})
  }
  copy(source,"restaurants.sqlite",backup)
  const health=await call("/api/monitor",undefined,platform)
  assert.ok(health.backup.verified)
  assert.equal(health.backup.failed,false)
  assert.ok(health.activity[0].lastSale)
  copy(restore,backup,"restaurants.sqlite")
  for (const target of [source,restore]) {
    await stop()
    await boot(target)
    const rootKey=(await call("/api/login",rootAccount)).token
    const status=await call("/api/monitor",undefined,rootKey)
    assert.equal(status.build,health.build)
    assert.deepEqual(status.backup,target===source?health.backup:null)
    await call("/api/report",undefined,admin,401)
    const operator=(await call("/api/login",staff)).token
    await call("/api/report",undefined,operator,403)
    await call("/api/board",undefined,kitchen,401)
    const reopened=(await call("/api/screens",{scope:"kitchen"},operator)).token
    const {orders}=await call("/api/board",undefined,reopened)
    assert.equal(orders.length,1)
    assert.deepEqual([orders[0].number,orders[0].stage,orders[0].done],[receipt.number,1,[0]])
    assert.deepEqual(await call("/api/track",undefined,receipt.tracking),{name:"Exercice",number:receipt.number,stage:1,brand})
    assert.deepEqual(await call("/api/checkout",sale,operator),receipt)
    await call("/api/actions",refund,operator)
    const key=(await call("/api/login",owner)).token
    await call("/api/shift",expense,operator)
    await call("/api/shift",close,operator)
    const drawer=await call("/api/shift",undefined,key)
    assert.deepEqual([drawer.state,drawer.history.length,drawer.history[0].difference],["review",3,-100])
    assert.equal((await call("/api/plan",undefined,key)).limits.name,"Pilot")
    const report=await call("/api/report",undefined,key)
    assert.deepEqual([report.tickets,report.cash,report.grossMargin,report.refunds],[1,6500,3600,500])
    assert.equal((await call("/api/catalog",undefined,key))[0].stock,1)
    const {inventory,settings}=await call("/api/insights",undefined,key)
    assert.equal(inventory.items[0].units,60)
    assert.equal(inventory.links[0].amount,20)
    assert.deepEqual(settings.brand,brand)
  }
})
