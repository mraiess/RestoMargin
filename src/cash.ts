import {casablanca} from "./calendar.ts"
import type {DatabaseSync} from "node:sqlite"
import {fields,cents,text} from "./validation.ts"
import {auditChange,operator,transaction,type Session} from "./store.ts"
import {amount} from "./sale.ts"
import {reconcile} from "./shift.ts"

const calendar=new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Casablanca",dateStyle:"short"})

function journal(db:DatabaseSync,{tenant}:Session,date:string) {
  const midnight=Date.parse(date+"T00:00:00Z")
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(midnight) ||
      new Date(midnight).toISOString().slice(0,10)!==date) throw Error("Invalid date")
  // Bound the indexed UTC scan, then apply the actual local offset at each posting.
  const start=new Date(midnight-86400000).toISOString()
  const end=new Date(midnight+2*86400000).toISOString()
  const rows=db.prepare(`WITH postings AS (
    SELECT tenant,id,'ticket' source,operator,at,id ticket,'sale:'||id movement,
      'sale' kind,'' reason,json_extract(snapshot,'$.receipt.total') value
      FROM tickets WHERE tenant=? AND at>=? AND at<?
    UNION ALL
    SELECT tenant,id,'audit',operator,json_extract(event,'$.at'),ticket,id,
      json_extract(event,'$.kind'),json_extract(event,'$.reason'),json_extract(event,'$.value')
      FROM audit WHERE tenant=? AND json_extract(event,'$.at')>=? AND json_extract(event,'$.at')<?
    )
    SELECT p.at,p.kind,p.ticket ticketId,p.reason,p.value,coalesce(a.name,p.operator) operator,
      s.seq,c.delta,c.ticket linked
    FROM postings p JOIN stream s ON s.tenant=p.tenant AND s.kind=p.source AND s.id=p.id
    LEFT JOIN accounts a ON a.tenant=p.tenant AND a.id=p.operator
    LEFT JOIN cash c ON c.tenant=p.tenant AND c.movement=p.movement
    ORDER BY p.at DESC,s.seq DESC`).all(tenant,start,end,tenant,start,end)
  let sales=0,refunds=0,revision=0
  const entries=[]
  for (const row of rows) {
    const at=String(row.at)
    if (calendar.format(new Date(at))!==date) continue
    const {kind,operator,ticketId,reason}=row
    const value=amount(Number(row.value))
    const delta=kind==="sale"?value:kind==="refund"?-value:null
    if (row.delta!==delta || (delta!==null && row.linked!==ticketId)) throw Error("Cash ledger mismatch")
    if (kind==="sale") sales=amount(sales+value)
    if (kind==="refund") refunds=amount(refunds+value)
    revision=Math.max(revision,Number(row.seq))
    entries.push({at,local:casablanca(at),operator,kind,ticketId,reason,value,delta:delta??0})
  }
  let expenses=0,expenseRevision=0
  const payouts=db.prepare(`SELECT c.at,c.seq,c.reason,coalesce(a.name,c.operator) operator,json_extract(c.details,'$.value') value
    FROM changes c LEFT JOIN accounts a ON c.tenant=a.tenant AND c.operator=a.id
    WHERE c.tenant=? AND c.kind='shift' AND c.at>=? AND c.at<? AND json_extract(c.details,'$.kind')='expense'
    ORDER BY c.seq DESC`).all(tenant,start,end)
  for (const row of payouts) {
    const at=String(row.at)
    if (calendar.format(new Date(at))!==date) continue
    const value=amount(Number(row.value))
    expenses=amount(expenses+value)
    expenseRevision=Math.max(expenseRevision,Number(row.seq))
    entries.push({at,local:casablanca(at),operator:row.operator,kind:"expense",ticketId:null,reason:row.reason,value,delta:-value})
  }
  if (expenses) entries.sort((a,b)=>b.at.localeCompare(a.at))
  const net=reconcile(0,entries.map(e=>e.delta),0).expected
  const history=db.prepare(`SELECT c.seq,c.reference id,c.at,c.reason note,c.details,
    coalesce(a.name,c.operator) operator FROM changes c
    LEFT JOIN accounts a ON a.tenant=c.tenant AND a.id=c.operator
    WHERE c.tenant=? AND c.kind='cashCheck' AND json_extract(c.details,'$.date')=?
    ORDER BY c.seq DESC`).all(tenant,date)
  const checks=history.map(({id,at,note,operator,details})=>({id,at,local:casablanca(at),note,operator,...JSON.parse(String(details))}))
  return {date,revision:revision+"-"+(history[0]?.seq??0)+"-"+expenseRevision,sales,refunds,expenses,net,entries,checks}
}

export function cashDay(db:DatabaseSync,session:Session,date:string) {
  return transaction(db,()=>{
    if (operator(db,session).role!=="owner") throw Error("Forbidden")
    return journal(db,session,date)
  })
}

// Observations are append-only owner audit records. They never move cash or close service.
export function saveCheck(db:DatabaseSync,session:Session,input:unknown) {
  return transaction(db,()=>{
    if (operator(db,session).role!=="owner") throw Error("Forbidden")
    const data=fields(input,["date","id","revision","opening","counted","note"])
    const date=text(data.date),id=text(data.id),revision=text(data.revision)
    const opening=cents(data.opening),counted=cents(data.counted)
    const note=data.note===""?"":text(data.note).trim()
    const prior=db.prepare(`SELECT operator,reason,details FROM changes
      WHERE tenant=? AND kind='cashCheck' AND reference=?`).get(session.tenant,id)
    if (prior) {
      const saved=JSON.parse(String(prior.details))
      if (prior.operator!==session.user || prior.reason!==note || saved.date!==date ||
          saved.revision!==revision || saved.opening!==opening || saved.counted!==counted) {
        throw Error("Count conflict")
      }
      return saved
    }
    const day=journal(db,session,date)
    if (day.revision!==revision) throw Error("Journal conflict")
    const result=reconcile(opening,day.entries.map(e=>e.delta).reverse(),counted)
    if (result.difference && !note) throw Error("Invalid discrepancy note")
    const details={date,revision,opening,sales:day.sales,refunds:day.refunds,expenses:day.expenses,...result}
    auditChange(db,session,"cashCheck",id,note,details)
    return details
  })
}
