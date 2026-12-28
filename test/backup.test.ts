import {mkdtempSync,readFileSync,rmSync,statSync,writeFileSync} from "node:fs"
import {join} from "node:path"
import {tmpdir} from "node:os"
import assert from "node:assert/strict"
import test from "node:test"
import {checkout} from "../src/checkout.ts"
import {snapshot} from "../src/backup.ts"
import {openStore,sell,record} from "../src/store.ts"
import {seed,session,order} from "./fixtures.ts"
import {application} from "../src/http.ts"

test("health and restore drill preserve original postings and refuse overwrites",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"rm-copy-"))
  const [live,copy,restore,invalid]=["live","backup","restore","invalid"].map(file=>join(dir,file))
  const db=openStore(live)
  t.after(()=>{db.close();rmSync(dir,{recursive:true})})
  seed(db)
  const receipt=sell(db,session,order)
  const health=await application(db)(new Request("http://localhost/health"))
  assert.deepEqual(await health.json(),{ok:true})
  await snapshot(live,copy)
  assert.equal(statSync(copy).mode&0o777,0o600)
  await assert.rejects(snapshot(copy,live))
  writeFileSync(invalid,"bad")
  await assert.rejects(snapshot(invalid,restore))
  await snapshot(copy,restore)
  const recovered=openStore(restore)
  try {
    assert.deepEqual(sell(recovered,session,order),receipt)
    assert.equal(recovered.prepare("SELECT count(*) n FROM cash").get()?.n,1)
    assert.equal(recovered.prepare("SELECT stock FROM menu WHERE tenant='a'").get()?.stock,0)
  } finally {recovered.close()}
})

import {DatabaseSync} from "node:sqlite"
import {checkpoint,pending,replicate} from "../src/sync.ts"
import {cashDay,saveCheck} from "../src/cash.ts"
import {report} from "../src/report.ts"

test("version 8 upgrade and restore retain cash checks and replay only outstanding movements",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"rm-upgrade-"))
  const [live,receiver,preUpgrade,restored]=["live","remote","v8","recovered"].map(file=>join(dir,file))
  t.after(()=>rmSync(dir,{recursive:true}))
  const owner={tenant:"a",user:"boss"}
  const date="2026-12-23"
  let origin=""
  for (const file of [live,receiver]) {
    const v8=new DatabaseSync(file)
    try {
      for (let n=1;n<=8;n++) v8.exec(readFileSync(new URL("../src/migrations/00"+n+".sql",import.meta.url),"utf8"))
      v8.exec("PRAGMA user_version=8")
      seed(v8)
      // A frozen v8 store has neither availability columns nor numbered orders.
      const {ticket}=checkout(new Map([["T",{name:"Tacos",price:3500,cost:1450,stock:1}]]),order)
      v8.prepare("INSERT INTO tickets VALUES ('a','t1','clerk','2026-12-23T14:30:00.000Z',?,1450)").run(JSON.stringify(ticket))
      v8.exec("UPDATE menu SET stock=0 WHERE tenant='a'; INSERT INTO cash VALUES ('a','t1','sale:t1',3500)")
      if (file===live) origin=String(v8.prepare("SELECT id FROM origin").get()!.id)
      v8.prepare("INSERT INTO sync_state VALUES ('a',?,2,'2026-12-23T14:31:00.000Z')").run(origin)
      if (file===live) {
        record(v8,session,"r",{kind:"refund",value:300,reason:"Retour"},"t1")
        v8.exec("UPDATE audit SET event=json_set(event,'$.at','2026-12-23T14:32:00.000Z')")
      }
    } finally {v8.close()}
  }
  await snapshot(live,preUpgrade)
  const till=openStore(live),mirror=openStore(receiver)
  try {
    assert.deepEqual(checkpoint(till,"a"),{origin,cursor:2,at:"2026-12-23T14:31:00.000Z",partial:false})
    assert.ok(pending(till,"a"))
    assert.equal(till.prepare("SELECT tracked FROM product_meta WHERE tenant='a'").get()!.tracked,1)
    assert.equal(sell(till,session,order).total,3500)
    const day=cashDay(till,owner,date)
    assert.equal(day.net,3200)
    saveCheck(till,owner,{date,id:"count",revision:day.revision,opening:500,counted:3650,note:"Écart"})
    await snapshot(live,restored)
  } finally {till.close()}
  const recovered=openStore(restored)
  try {
    assert.equal(cashDay(recovered,owner,date).checks[0].difference,-50)
    replicate(recovered,mirror,"a")
    assert.equal(report(mirror,owner).cash,3200)
    assert.equal(report(mirror,owner).tickets,1)
    assert.equal(pending(recovered,"a"),false)
    assert.deepEqual(cashDay(mirror,owner,date).checks,[])
    const original=new DatabaseSync(preUpgrade,{readOnly:true})
    try {assert.equal(original.prepare("PRAGMA user_version").get()!.user_version,8)}
    finally {original.close()}
  } finally {recovered.close();mirror.close()}
})

import {snapshotWithStatus,backupStatus} from "../src/backup.ts"
import {monitor} from "../src/monitor.ts"

test("monitor distinguishes verified copies, failures, missing evidence, stale sync and pending sales",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"rm-monitor-"))
  const [live,copy]=["store.sqlite","snapshot.sqlite"].map(f=>join(dir,f))
  const db=openStore(live)
  t.after(()=>{db.close();rmSync(dir,{recursive:true})})
  seed(db)
  sell(db,session,order)
  const read=(now=Date.now())=>monitor(db,now,"a",[])
  assert.equal(read().backup,null)
  assert.deepEqual(read().sync,{tenant:"a",pending:true,at:null,stale:false})
  await snapshotWithStatus(live,copy)
  const verified=backupStatus(db)
  assert.ok(verified?.verified)
  assert.equal(verified.failed,false)
  assert.equal(read().backup?.stale,false)
  assert.equal(read(Date.now()+86401000).backup?.stale,true)
  assert.equal(statSync(live+".health.json").mode&0o777,0o600)
  await assert.rejects(snapshotWithStatus(live,copy))
  assert.equal(backupStatus(db)?.verified,verified.verified)
  assert.equal(backupStatus(db)?.failed,true)
  assert.doesNotMatch(JSON.stringify(read()),/store.sqlite|snapshot.sqlite|tacos|ticketId/i)
  const receiver=openStore(copy)
  try {
    assert.equal(backupStatus(receiver),null)
    const mirror=openStore(":memory:")
    try {seed(mirror);replicate(db,mirror,"a")} finally {mirror.close()}
    assert.equal(read().sync?.pending,false)
    assert.equal(read().sync?.stale,false)
    assert.equal(read(Date.now()+60001).sync?.stale,true)
  }finally{receiver.close()}
  writeFileSync(live+".health.json","{}")
  assert.equal(backupStatus(db),null)
})
