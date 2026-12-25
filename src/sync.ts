import type {DatabaseSync,SQLOutputValue} from "node:sqlite"
import {amount} from "./sale.ts"
import {transaction} from "./store.ts"

export function pending(db:DatabaseSync,tenant:string) {
  return Boolean(db.prepare(`SELECT 1 FROM stream LEFT JOIN sync_state USING(tenant)
    WHERE tenant=? AND seq>coalesce(cursor,0) LIMIT 1`).get(tenant))
}

export const maxBatchBytes=8*1024*1024
type Checkpoint = {origin:string,cursor:number,at:string,partial:boolean}
type Row = Record<string,SQLOutputValue>

export function checkpoint(db:DatabaseSync,tenant:string):Checkpoint|null {
  const row=db.prepare("SELECT origin,cursor,synced_at,partial FROM sync_state WHERE tenant=?").get(tenant)
  return row?{origin:String(row.origin),cursor:Number(row.cursor),at:String(row.synced_at),partial:!!row.partial}:null
}

export function acknowledge(db:DatabaseSync,tenant:string,state:Checkpoint) {
  db.prepare(`INSERT INTO sync_state(tenant,origin,cursor,synced_at,partial) VALUES (?,?,?,?,?)
    ON CONFLICT(tenant) DO UPDATE SET cursor=excluded.cursor,synced_at=excluded.synced_at,
      partial=excluded.partial`)
    .run(tenant,state.origin,state.cursor,state.at,Number(state.partial))
}

// Cash and discounts travel with their parent, even for migration 003's table-ordered history.
// A page is read under one snapshot. Network I/O happens only after the transaction commits.
export function collect(source:DatabaseSync,tenant:string,saved:Checkpoint|null,limit=maxBatchBytes) {
  return transaction(source,()=>{
    const cursor=saved?.cursor??0
    const origin=String(source.prepare("SELECT id FROM origin").get()!.id)
    const latest=Number(source.prepare("SELECT max(seq) n FROM stream WHERE tenant=?").get(tenant)?.n??0)
    if (saved && (saved.origin!==origin || latest<cursor || !Number.isSafeInteger(cursor) || cursor<0)) {
      throw Error("Source changed")
    }
    const state={origin,cursor:latest,at:new Date().toISOString(),partial:false}
    const batch={tenant,cursor,tickets:[] as Row[],audit:[] as Row[],cash:[] as Row[],state}
    // Full cursor and timestamp reserve the longest header. Include one separator per row.
    let bytes=Buffer.byteLength(JSON.stringify(batch))
    const stream=source.prepare(`SELECT seq,kind,id FROM stream WHERE tenant=? AND seq>?
      AND (kind='ticket' OR (kind='audit' AND substr(id,1,9)<>'discount:')) ORDER BY seq`)
    const ticketById=source.prepare("SELECT * FROM tickets WHERE tenant=? AND id=?")
    const auditById=source.prepare("SELECT * FROM audit WHERE tenant=? AND id=?")
    const cashById=source.prepare("SELECT * FROM cash WHERE tenant=? AND movement=?")
    let last=cursor
    for (const {seq,kind,id} of stream.iterate(tenant,cursor)) {
      const sale=kind==="ticket"
      const ticket=sale?ticketById.get(tenant,id):undefined
      const event=auditById.get(tenant,sale?"discount:"+id:id)
      const cash=cashById.get(tenant,sale?"sale:"+id:id)
      if (sale ? !ticket : !event) throw Error("Incomplete posting")
      for (const row of [ticket,event,cash]) if (row) bytes+=Buffer.byteLength(JSON.stringify(row))+1
      if (bytes>limit || batch.tickets.length+batch.audit.length>=512) {
        if (last===cursor) throw Error("Posting exceeds sync limit")
        state.cursor=last
        state.at=saved?.at??""
        state.partial=true
        break
      }
      if (ticket) batch.tickets.push(ticket)
      if (event) batch.audit.push(event)
      if (cash) batch.cash.push(cash)
      last=Number(seq)
    }
    return batch
  })
}

// Validate both sides of each movement before accepting the page's cursor.
function verifyPostings(batch:ReturnType<typeof collect>) {
  const cash=new Map(batch.cash.map(row=>[row.movement,row]))
  const discounts=new Map<SQLOutputValue,number>()
  function match(id:SQLOutputValue,ticket:SQLOutputValue,delta:number) {
    const row=cash.get(id)
    if (!row || row.ticket!==ticket || row.delta!==delta) throw Error("Invalid cash posting")
    cash.delete(id)
  }
  for (const row of batch.tickets) {
    const {receipt}=JSON.parse(String(row.snapshot))
    if (receipt.ticketId!==row.id) throw Error("Invalid ticket posting")
    match("sale:"+row.id,row.id,amount(receipt.total))
    if (receipt.discount) discounts.set(row.id,amount(receipt.discount))
  }
  for (const row of batch.audit) {
    const event=JSON.parse(String(row.event))
    if (event.ticketId!==row.ticket || event.operator!==row.operator) throw Error("Invalid audit posting")
    if (event.kind==="refund") {
      if (!amount(event.value) || event.cash!==-event.value) throw Error("Invalid refund posting")
      match(row.id,row.ticket,event.cash)
    } else if (event.cash!==0) throw Error("Invalid audit posting")
    if (event.kind==="discount") {
      if (discounts.get(row.ticket)!==event.value) throw Error("Invalid discount posting")
      discounts.delete(row.ticket)
    }
  }
  if (cash.size || discounts.size) throw Error("Unmatched posting")
}

export function applyBatch(mirror:DatabaseSync,tenant:string,batch:ReturnType<typeof collect>) {
  return transaction(mirror,()=>{
    const prior=checkpoint(mirror,tenant)
    if (batch.tenant!==tenant || (prior?.cursor??0)!==batch.cursor ||
        (prior && prior.origin!==batch.state.origin) || !Number.isSafeInteger(batch.state.cursor) ||
        batch.state.cursor<batch.cursor || typeof batch.state.partial!=="boolean" ||
        (batch.state.partial && (batch.state.cursor===batch.cursor || batch.state.at!==(prior?.at??"")))) throw Error("Unexpected sync position")
    verifyPostings(batch)
    const actor=mirror.prepare("INSERT OR IGNORE INTO users VALUES (?,?,'cashier')")
    for (const row of [...batch.tickets,...batch.audit]) {
      if (row.tenant!==tenant) throw Error("Invalid tenant")
      actor.run(tenant,row.operator)
    }
    const ticket=mirror.prepare("INSERT INTO tickets VALUES (?,?,?,?,?,?)")
    for (const row of batch.tickets) {
      ticket.run(tenant,row.id,row.operator,row.at,row.snapshot,row.cost)
    }
    const audit=mirror.prepare("INSERT INTO audit VALUES (?,?,?,?,?)")
    for (const row of batch.audit) {
      audit.run(tenant,row.id,row.ticket,row.operator,row.event)
    }
    const cash=mirror.prepare("INSERT INTO cash VALUES (?,?,?,?)")
    for (const row of batch.cash) {
      if (row.tenant!==tenant) throw Error("Invalid tenant")
      cash.run(tenant,row.ticket,row.movement,row.delta)
    }
    acknowledge(mirror,tenant,batch.state)
    return batch.state
  })
}

export function replicate(source:DatabaseSync,mirror:DatabaseSync,tenant:string) {
  let state=checkpoint(mirror,tenant)
  do {
    state=applyBatch(mirror,tenant,collect(source,tenant,state))
    acknowledge(source,tenant,state)
  } while (state.partial)
}
