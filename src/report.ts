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
      history.push(JSON.parse(String(row.event)))
      events.set(id,history)
    }
    return db.prepare(`SELECT t.id,t.at,t.snapshot,t.cost,coalesce(a.name,t.operator) operator
      FROM tickets t LEFT JOIN accounts a ON t.tenant=a.tenant AND t.operator=a.id
      WHERE t.tenant=? ORDER BY t.at DESC,t.rowid DESC`).all(tenant).map(row=>{
      const {receipt} = JSON.parse(String(row.snapshot))
      const history = events.get(String(row.id))??[]
      const cash = history.reduce((sum:number,event)=>sum+event.cash,receipt.total)
      return {receipt,operator:row.operator,at:row.at,cost:row.cost,cash,
        margin:cash-Number(row.cost),events:history}
    })
  })
}
