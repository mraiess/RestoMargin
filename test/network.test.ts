import {mkdtempSync,rmSync,readFileSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {once} from "node:events"
import {execFileSync} from "node:child_process"
import assert from "node:assert/strict"
import test from "node:test"
import {openStore,sell,record} from "../src/store.ts"
import {pending,checkpoint} from "../src/sync.ts"
import {receiver,push,remoteRequest} from "../src/remote.ts"
import {session,order,seed} from "./fixtures.ts"

test("HTTPS owner connection survives outage, restart and lost acknowledgement without duplicate cash",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"rm-tls-"))
  const path=join(dir,"source.sqlite")
  let db=openStore(path)
  const mirror=openStore(join(dir,"remote.sqlite"))
  t.after(()=>{db.close();mirror.close();rmSync(dir,{recursive:true})})
  seed(db)
  execFileSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-days","1","-subj","/CN=localhost",
    "-addext","subjectAltName=IP:127.0.0.1","-keyout",join(dir,"key"),"-out",join(dir,"cert")],{stdio:"ignore"})
  const tls={key:readFileSync(join(dir,"key")),cert:readFileSync(join(dir,"cert"))}
  const settings={tenant:"a",secret:"a".repeat(48),ownerKey:"b".repeat(48)}
  const host=receiver(mirror,settings,tls)
  t.after(()=>host.close())
  host.listen(0,"127.0.0.1")
  await once(host,"listening")
  const address=host.address()
  if (!address || typeof address==="string") throw Error("Expected TCP address")
  const target={...settings,url:"https://127.0.0.1:"+address.port,ca:tls.cert}
  const dashboard=()=>remoteRequest({...target,secret:settings.ownerKey},"/api/report")
  assert.equal((await remoteRequest({...target,secret:settings.ownerKey},"/api/session")).role,"owner")
  await assert.rejects(remoteRequest(target,"/api/report"))
  await assert.rejects(remoteRequest({...target,secret:settings.ownerKey},"/sync"))
  await assert.rejects(push(db,{...target,tenant:"b"}))
  await push(db,target)
  assert.equal((await dashboard()).cash,0)
  host.close()
  await once(host,"close")
  sell(db,session,order)
  record(db,session,"refund",{kind:"refund",value:500,reason:"return"},"t1")
  await assert.rejects(push(db,target))
  db.close()
  db=openStore(path)
  assert.ok(pending(db,"a"))
  host.listen(address.port,"127.0.0.1")
  await once(host,"listening")
  db.exec("CREATE TRIGGER lost BEFORE INSERT ON sync_state BEGIN SELECT RAISE(ABORT,'lost'); END")
  await assert.rejects(push(db,target),/lost/)
  assert.ok(pending(db,"a"))
  db.exec("DROP TRIGGER lost")
  await push(db,target)
  await push(db,target)
  assert.ok(!pending(db,"a"))
  const data=await dashboard()
  assert.equal(data.cash,3000)
  assert.equal(data.grossMargin,1550)
  assert.equal(data.tickets,1)
  assert.equal(data.exceptions.length,1)
  assert.ok(Date.parse(data.lastSync))
  assert.equal(mirror.prepare("SELECT count(*) n FROM cash").get()?.n,2)

  // More than 8 MiB of real UTF-8 snapshots. Lose the first page's local acknowledgement.
  const lines=Array.from({length:110},(_,i)=>({sku:"sku"+i,quantity:1}))
  const insert=db.prepare("INSERT INTO menu VALUES ('a',?,?,10,5,100)")
  for (const {sku} of lines) insert.run(sku,"茶".repeat(255))
  for (let i=0;i<100;i++) {
    sell(db,session,{ticketId:"large"+i,lines,tender:1100,discount:{value:100,reason:"Promo"}})
  }
  const bytes=db.prepare("SELECT sum(length(cast(snapshot AS blob))) n FROM tickets").get()!.n
  assert.ok(Number(bytes)>8*1024*1024)
  db.exec("CREATE TRIGGER lost BEFORE INSERT ON sync_state BEGIN SELECT RAISE(ABORT,'page lost'); END")
  await assert.rejects(push(db,target),/page lost/)
  const partial=await dashboard()
  assert.ok(partial.tickets>1 && partial.tickets<101)
  assert.equal(partial.catchingUp,true)
  assert.equal(partial.lastSync,data.lastSync)
  assert.equal(partial.cash,3000+(partial.tickets-1)*1000)
  assert.ok(pending(db,"a"))
  db.exec("DROP TRIGGER lost")
  db.close()
  db=openStore(path)
  record(db,session,"late",{kind:"refund",value:200,reason:"return"},"large0")
  await push(db,target)
  const done=await dashboard()
  assert.equal(done.tickets,101)
  assert.equal(done.cash,102800)
  assert.equal(done.catchingUp,false)
  assert.equal(done.exceptions.length,102)
  assert.deepEqual(checkpoint(db,"a"),checkpoint(mirror,"a"))
  assert.ok(!pending(db,"a"))
})
