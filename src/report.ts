import {casablanca} from "./calendar.ts"
import {checkpoint} from "./sync.ts"
import type {DatabaseSync} from "node:sqlite"
import {allowed,amount} from "./sale.ts"
import type {Audit} from "./actions.ts"
import {operator,transaction,type Session} from "./store.ts"
import {reconcile} from "./shift.ts"

// All recorded service, independent of the still-open shift and day cut-off policy.
export function report(db:DatabaseSync,session:Session) {
  return transaction(db,()=>{
    if (!allowed(operator(db,session).role,"readRevenue")) throw Error("Forbidden")
    const {tenant} = session
    const rows = db.prepare(`SELECT cost,json_extract(snapshot,'$.receipt.total') AS total
      FROM tickets WHERE tenant=?`).all(tenant)
    const exceptions:Audit[] = db.prepare("SELECT event FROM audit WHERE tenant=? ORDER BY rowid DESC")
      .all(tenant).map(row=>JSON.parse(String(row.event)))
    const sales = rows.reduce((sum,row)=>amount(sum+Number(row.total)),0)
    const cost = rows.reduce((sum,row)=>amount(sum+Number(row.cost)),0)
    const refunds = exceptions.reduce((sum,event)=>amount(sum-event.cash),0)
    const movements = db.prepare("SELECT delta FROM cash WHERE tenant=?").all(tenant).map(row=>Number(row.delta))
    const {expected:cash,difference} = reconcile(0,movements,amount(sales-refunds))
    if (difference) throw Error("Cash ledger mismatch")
    const sync = checkpoint(db,tenant)
    return {tickets:rows.length,sales,cost,refunds,cash,grossMargin:cash-cost,exceptions,
      asOf:new Date().toISOString(),lastSync:sync?.at || null,catchingUp:sync?.partial??false}
  })
}

export function tickets(db:DatabaseSync,session:Session) {
  return transaction(db,()=>{
    if (operator(db,session).role!=="owner") throw Error("Forbidden")
    const {tenant} = session
    const events = new Map<string,Audit[]>()
    for (const row of db.prepare("SELECT ticket,event FROM audit WHERE tenant=? AND ticket IS NOT NULL ORDER BY rowid").all(tenant)) {
      const id = String(row.ticket)
      const history = events.get(id)??[]
      const event=JSON.parse(String(row.event))
      history.push({...event,local:casablanca(event.at)})
      events.set(id,history)
    }
    return db.prepare(`SELECT k.stage,k.forecast,k.started cooking,k.ready,k.collected,t.id,t.at,t.snapshot,t.cost,coalesce(a.name,t.operator) operator
      FROM tickets t LEFT JOIN kitchen k ON k.tenant=t.tenant AND k.ticket=t.id LEFT JOIN accounts a ON t.tenant=a.tenant AND t.operator=a.id
      WHERE t.tenant=? ORDER BY t.at DESC,t.rowid DESC`).all(tenant).map(row=>{
      const {receipt,costs} = JSON.parse(String(row.snapshot))
      const history = events.get(String(row.id))??[]
      const cash = history.reduce((sum:number,event)=>sum+event.cash,receipt.total)
      return {receipt,costs,forecast:row.forecast?JSON.parse(String(row.forecast)):undefined,stage:row.stage,cooking:row.cooking,ready:row.ready,collected:row.collected,local:casablanca(row.at),started:receipt.startedAt?casablanca(receipt.startedAt):undefined,operator:row.operator,at:row.at,cost:row.cost,cash,
        margin:cash-Number(row.cost),events:history}
    })
  })
}

// Lookup by exact reference only. Never expose the stored cost snapshot to the till.
export function receiptReview(db:DatabaseSync,session:Session,id:string) {
  operator(db,session)
  const row=db.prepare(`SELECT t.at,t.snapshot,
    (SELECT coalesce(sum(-json_extract(event,'$.cash')),0) FROM audit WHERE tenant=t.tenant AND ticket=t.id) refunded,
    EXISTS(SELECT 1 FROM audit WHERE tenant=t.tenant AND ticket=t.id AND json_extract(event,'$.kind')='cancel') cancelled
    FROM tickets t WHERE t.tenant=? AND t.id=?`).get(session.tenant,id)
  if (!row) return
  const {receipt}=JSON.parse(String(row.snapshot))
  return {at:row.at,local:casablanca(row.at),items:receipt.items,total:receipt.total,refunded:row.refunded,
    remaining:receipt.total-Number(row.refunded),cancelled:!!row.cancelled}
}

// Exclude shift revisions, session identifiers and other internal audit metadata.
export function serviceHistory(db:DatabaseSync,session:Session){
  if(operator(db,session).role!=="owner") throw Error("Forbidden")
  return db.prepare(`SELECT c.at,c.reference,c.kind,c.reason,c.details,coalesce(a.name,c.operator) operator
    FROM changes c LEFT JOIN accounts a ON c.tenant=a.tenant AND c.operator=a.id
    WHERE c.tenant=? AND c.kind IN ('shift','kitchen','order','discard','waste') ORDER BY c.seq`).all(session.tenant)
    .map(({at,reference,operator,reason,kind,details})=>{
      const d=JSON.parse(String(details))
      return {at,local:casablanca(at),operator,kind:kind==="shift"?d.kind:kind,number:d.number,stage:d.stage,
        id:kind==="shift" || kind==="waste"?undefined:reference,action:reason,value:d.value,difference:d.difference,
        note:kind==="waste"?d.quantity+" × "+d.name+" · "+reason:kind==="shift"?reason:undefined}
    })
}
