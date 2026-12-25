import {mkdtempSync,readFileSync,rmSync,statSync,writeFileSync} from "node:fs"
import {join} from "node:path"
import {tmpdir} from "node:os"
import assert from "node:assert/strict"
import test from "node:test"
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
      sell(v8,session,order)
      v8.exec("UPDATE tickets SET at='2026-12-23T14:30:00.000Z'")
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
