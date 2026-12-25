import test from "node:test"
import assert from "node:assert/strict"
import {mkdtempSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {openStore,record,sell} from "../src/store.ts"
import {replicate,pending,collect,applyBatch,checkpoint} from "../src/sync.ts"
import {report} from "../src/report.ts"
import {seed,session,order} from "./fixtures.ts"

test("local outage, restart, lost ack, replay and tenant isolation",t=>{
  const dir = mkdtempSync(join(tmpdir(),"rm-sync-"))
  const path = join(dir,"till.sqlite")
  let db = openStore(path)
  const mirror = openStore(join(dir,"mirror.sqlite"))
  t.after(()=>{db.close();mirror.close();rmSync(dir,{recursive:true})})
  seed(db)
  seed(mirror)
  sell(db,session,order)
  sell(db,{...session,tenant:"b"},order)
  record(db,session,"r",{kind:"refund",value:100,reason:"return"},"t1")
  db.close()
  db = openStore(path)
  assert.ok(pending(db,"a"))
  const owner = {tenant:"a",user:"boss"}
  db.exec("CREATE TRIGGER fail BEFORE INSERT ON sync_state BEGIN SELECT RAISE(ABORT,'lost ack'); END")
  assert.throws(()=>replicate(db,mirror,"a"),/lost ack/)
  assert.ok(pending(db,"a"))
  assert.equal(report(mirror,owner).cash,3400)
  db.exec("DROP TRIGGER fail")
  replicate(db,mirror,"a")
  assert.ok(!pending(db,"a"))
  assert.ok(pending(db,"b"))
  const data = report(mirror,owner)
  assert.ok(data.lastSync)
  assert.equal(data.tickets,1)
  assert.equal(data.cash,3400)
  assert.equal(data.exceptions.length,1)
  assert.equal(mirror.prepare("SELECT count(*) n FROM tickets WHERE tenant='b'").get()?.n,0)
  assert.equal(db.prepare("SELECT stock FROM menu WHERE tenant='a'").get()?.stock,0)
  record(db,session,"d",{kind:"openDrawer",reason:"count"})
  assert.ok(pending(db,"a"))
  replicate(db,mirror,"a")
  assert.equal(report(mirror,owner).exceptions.length,2)
  const other = openStore(":memory:")
  seed(other)
  assert.throws(()=>replicate(other,mirror,"a"),/Source changed/)
  other.close()
})

test("bounded pages include cash and discounts even with legacy table-ordered stream rows",t=>{
  const source=openStore(":memory:"),mirror=openStore(":memory:")
  t.after(()=>{source.close();mirror.close()})
  seed(source)
  seed(mirror)
  source.exec("UPDATE menu SET stock=20")
  const owner={tenant:"a",user:"boss"}
  for (let i=0;i<12;i++) {
    const ticketId="t"+i
    sell(source,session,{...order,ticketId,discount:{value:200,reason:"Réduction"}})
    record(source,session,"r"+i,{kind:"refund",value:100,reason:"Retour"},ticketId)
    if (i%2===0) record(source,session,"d"+i,{kind:"openDrawer",reason:"Échange"})
  }
  // Reproduce migration 003 on a database containing earlier sales.
  source.exec(`DELETE FROM stream;
    INSERT INTO stream(tenant,kind,id) SELECT tenant,'ticket',id FROM tickets;
    INSERT INTO stream(tenant,kind,id) SELECT tenant,'audit',id FROM audit;
    INSERT INTO stream(tenant,kind,id) SELECT tenant,'cash',movement FROM cash;`)
  let pages=0
  do {
    const saved=checkpoint(mirror,"a")
    const batch=collect(source,"a",saved,2200)
    assert.ok(Buffer.byteLength(JSON.stringify(batch))<=2200)
    assert.ok(batch.state.cursor>batch.cursor)
    applyBatch(mirror,"a",batch)
    const totals=report(mirror,owner)
    assert.equal(totals.cash,totals.tickets*3300-totals.refunds)
    assert.equal(totals.exceptions.filter(e=>e.kind==="discount").length,totals.tickets)
    assert.equal(totals.catchingUp,batch.state.partial)
    if (totals.catchingUp) assert.equal(totals.lastSync,null)
    pages++
  } while (checkpoint(mirror,"a")?.partial)
  assert.ok(pages>2)
  const result=report(mirror,owner)
  assert.equal(result.cash,38400)
  assert.equal(result.exceptions.length,30)
  assert.ok(result.lastSync)
})

test("receiver refuses incomplete or inconsistent pages without advancing its checkpoint",t=>{
  const source=openStore(":memory:"),mirror=openStore(":memory:")
  t.after(()=>{source.close();mirror.close()})
  seed(source)
  seed(mirror)
  sell(source,session,{...order,discount:{value:300,reason:"Promo"}})
  record(source,session,"r",{kind:"refund",value:400,reason:"Retour"},"t1")
  const batch=collect(source,"a",null)
  for (const patch of [
    {cash:batch.cash.slice(1)},
    {audit:batch.audit.slice(1)},
    {cash:batch.cash.map(row=>({...row,delta:1}))},
    {cash:batch.cash.map(row=>({...row,ticket:"wrong"}))},
    {audit:batch.audit.slice(0,1)}
  ]) {
    assert.throws(()=>applyBatch(mirror,"a",{...batch,...patch}),/posting/)
    assert.equal(checkpoint(mirror,"a"),null)
    assert.equal(mirror.prepare("SELECT count(*) n FROM tickets").get()?.n,0)
  }
  applyBatch(mirror,"a",batch)
  assert.equal(report(mirror,{tenant:"a",user:"boss"}).cash,2800)
})
