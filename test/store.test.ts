import test from "node:test"
import assert from "node:assert/strict"
import {mkdtempSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {Worker} from "node:worker_threads"
import {ingredient,recipe} from "../src/ingredients.ts"
import {openStore,sell} from "../src/store.ts"
import {seed,session,order} from "./fixtures.ts"

test("tenant keys, rollback and replay across restart",t=>{
  const dir = mkdtempSync(join(tmpdir(),"rm-"))
  const path = join(dir,"test.sqlite")
  let db = openStore(path)
  t.after(()=>{db.close();rmSync(dir,{recursive:true})})
  seed(db)
  assert.throws(()=>sell(db,{...session,user:"unknown"},order),/Forbidden/)
  db.exec("CREATE TRIGGER fail BEFORE INSERT ON cash BEGIN SELECT RAISE(ABORT,'stop'); END")
  assert.throws(()=>sell(db,session,order),/stop/)
  assert.equal(db.prepare("SELECT count(*) n FROM tickets").get()?.n,0)
  db.exec("DROP TRIGGER fail")
  const sold = sell(db,session,order)
  db.close()
  db = openStore(path)
  assert.deepEqual(sell(db,session,order),sold)
  assert.throws(()=>sell(db,session,{...order,tender:9000}),/conflict/)
  assert.equal(db.prepare("SELECT count(*) n FROM cash").get()?.n,1)
  assert.equal(sell(db,{...session,tenant:"b"},order).total,2000)
  assert.equal(sold.total,3500)
  assert.throws(()=>db.exec("UPDATE menu SET stock=-1"))
})
for(const shared of [false,true]) test(shared?"two tills race for the last ingredient portion":"two SQLite connections race for one unit",async t=>{
  const dir = mkdtempSync(join(tmpdir(),"rm-"))
  const path = join(dir,"race.sqlite")
  const db = openStore(path)
  t.after(()=>{db.close();rmSync(dir,{recursive:true})})
  seed(db)
  if(shared){
    const owner={tenant:"a",user:"boss"}
    db.exec("UPDATE menu SET stock=100 WHERE tenant='a' AND sku='T'")
    ingredient(db,owner,{name:"Cheese",unit:"g",units:40,mode:"set",version:0,reason:"Opening"})
    const version=db.prepare("SELECT version FROM product_meta WHERE tenant='a' AND sku='T'").get()!.version
    recipe(db,owner,{sku:"T",version,parts:[{name:"Cheese",amount:40}]})
  }
  const gate = new Int32Array(new SharedArrayBuffer(4))
  const results = await Promise.all(["first","second"].map(ticketId=>new Promise<string>((resolve,reject)=>{
    const worker = new Worker(new URL("./race.ts",import.meta.url),{workerData:{path,ticketId,gate}})
    worker.on("error",reject)
    worker.on("message",resolve)
  })))
  assert.deepEqual(results.sort(),[shared?"Insufficient stock":"Insufficient stock: T","sold"])
  if(shared) assert.equal(db.prepare("SELECT units FROM ingredients WHERE tenant='a'").get()?.units,0)
  assert.equal(db.prepare("SELECT count(*) n FROM kitchen WHERE tenant='a'").get()?.n,1)
  assert.equal(db.prepare("SELECT stock FROM menu WHERE tenant='a'").get()?.stock,shared?99:0)
  assert.equal(db.prepare("SELECT sum(delta) total FROM cash").get()?.total,3500)
})

import {record} from "../src/store.ts"
test("audit retry, conflict and atomic refund posting",t=>{
  const db = openStore(":memory:")
  t.after(()=>db.close())
  seed(db)
  const discounted = {...order,discount:{value:500,reason:"promo"}}
  sell(db,session,discounted)
  sell(db,session,discounted)
  const refund = {kind:"refund",value:1800,reason:"return"} as const
  assert.throws(()=>record(db,{...session,tenant:"b"},"r",refund,"t1"),/Unknown ticket/)
  db.exec("CREATE TRIGGER fail BEFORE INSERT ON cash BEGIN SELECT RAISE(ABORT,'stop'); END")
  assert.throws(()=>record(db,session,"r",refund,"t1"),/stop/)
  db.exec("DROP TRIGGER fail")
  const event = record(db,session,"r",refund,"t1")
  assert.deepEqual(record(db,session,"r",refund,"t1"),event)
  assert.throws(()=>record(db,session,"r",{...refund,value:1},"t1"),/conflict/)
  assert.throws(()=>record(db,session,"r2",refund,"t1"),/refund/)
  record(db,session,"c",{kind:"cancel",reason:"error"},"t1")
  record(db,session,"d",{kind:"openDrawer",reason:"count"})
  assert.equal(db.prepare("SELECT sum(delta) total FROM cash").get()?.total,1200)
  assert.equal(db.prepare("SELECT count(*) n FROM audit").get()?.n,4)
  assert.equal(db.prepare("SELECT stock FROM menu WHERE tenant='a'").get()?.stock,0)
})
