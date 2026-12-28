import {casablanca} from "./calendar.ts"
import {createHmac,randomBytes,randomUUID} from "node:crypto"
import type {DatabaseSync} from "node:sqlite"
import {reconcile} from "./shift.ts"
import {cents,fields,text} from "./validation.ts"
import {auditChange,operator,transaction,type Session} from "./store.ts"

type State="new"|"open"|"review"|"closed"
type Position={state:State,opening:number,cursor:number,expenses:number}
function last(db:DatabaseSync,tenant:string) {
  return db.prepare("SELECT seq,details FROM changes WHERE tenant=? AND kind='shift' ORDER BY seq DESC LIMIT 1").get(tenant)
}
function position(row:ReturnType<typeof last>):Position {
  return row?JSON.parse(String(row.details)):{state:"new",opening:0,cursor:0,expenses:0}
}
function cursor(db:DatabaseSync,tenant:string) {
  return Number(db.prepare("SELECT max(seq) n FROM stream WHERE tenant=? AND kind='cash'").get(tenant)!.n??0)
}
// Bind a count to the current cash postings and drawer events without exposing their numbers.
const revisionKey=randomBytes(32)
function current(db:DatabaseSync,tenant:string) {
  const previous=last(db,tenant)
  const end=cursor(db,tenant)
  const revision=createHmac("sha256",revisionKey)
    .update(JSON.stringify([tenant,previous?.seq,end])).digest("hex")
  return {previous:position(previous),end,revision}
}

export function drawerClosed(db:DatabaseSync,tenant:string) {
  return ["closed","review"].includes(position(last(db,tenant)).state)
}

// Called inside the sale or refund transaction, only after checking for an exact retry.
// The first posting starts a zero-float service unless the till was explicitly opened.
export function requireDrawer(db:DatabaseSync,session:Session) {
  const state=position(last(db,session.tenant)).state
  if (state==="open") return
  if (state!=="new") throw Error("Drawer conflict")
  auditChange(db,session,"shift",randomUUID(),"Ouverture automatique",{
    kind:"open",value:0,state:"open",opening:0,expenses:0,cursor:cursor(db,session.tenant)
  })
}

export function readDrawer(db:DatabaseSync,session:Session) {
  return transaction(db,()=>{
    const {role}=operator(db,session)
    const {previous,revision}=current(db,session.tenant)
    const {state}=previous
    if (role!=="owner") return {state:state==="review"?"closed":state,revision}
    const history=db.prepare(`SELECT c.at,coalesce(a.name,c.operator) operator,c.reason,c.details
      FROM changes c LEFT JOIN accounts a ON a.tenant=c.tenant AND a.id=c.operator
      WHERE c.tenant=? AND c.kind='shift' ORDER BY c.seq DESC LIMIT 100`).all(session.tenant)
      .map(({at,operator,reason,details})=>{
        const {kind,value,opening,expenses,expected,difference}=JSON.parse(String(details))
        return {at,local:casablanca(at),operator,reason,kind,value,opening,expenses,expected,difference}
      })
    return {state,revision,history}
  })
}

export function changeDrawer(db:DatabaseSync,session:Session,input:unknown) {
  return transaction(db,()=>{
    const {role}=operator(db,session)
    const {tenant,user}=session
    const kind=fields(input,["id","revision","kind","value","reason"]).kind
    if (typeof kind!=="string" || !["open","expense","close","review"].includes(kind)) throw Error("Invalid shift")
    if (kind==="review" && role!=="owner") throw Error("Forbidden")
    const needsReason=kind==="expense" || kind==="review"
    const data=fields(input,["id","revision","kind",...(needsReason?["reason"]:[]),...(kind==="review"?[]:["value"])])
    const id=text(data.id),revision=text(data.revision),reason=needsReason?text(data.reason).trim():""
    const value=kind==="review"?0:cents(data.value)
    if (kind==="expense" && !value) throw Error("Invalid expense")
    const retry=db.prepare("SELECT operator,reason,details FROM changes WHERE tenant=? AND kind='shift' AND reference=?").get(tenant,id)
    if (retry) {
      const saved=JSON.parse(String(retry.details))
      if (retry.operator!==user || reason!==retry.reason || saved.kind!==kind || saved.value!==value || saved.revision!==revision) {
        throw Error("Shift conflict")
      }
      return {ok:true}
    }
    const snapshot=current(db,tenant)
    const {state,opening,expenses,cursor}=snapshot.previous
    if (revision!==snapshot.revision) throw Error("Shift conflict")
    const details={kind,revision,value,opening,expenses,cursor}
    if (kind==="open" && (state==="new" || state==="closed")) {
      auditChange(db,session,"shift",id,reason,{...details,state:"open",opening:value,expenses:0,cursor:snapshot.end})
    } else if (kind==="expense" && state==="open") {
      auditChange(db,session,"shift",id,reason,{...details,state,expenses:cents(expenses+value)})
    } else if (kind==="close" && state==="open") {
      if (db.prepare("SELECT 1 FROM order_queue WHERE tenant=? LIMIT 1").get(tenant)) throw Error("Order conflict")
      const moves=db.prepare(`SELECT c.delta FROM stream s JOIN cash c ON c.tenant=s.tenant AND c.movement=s.id
        WHERE s.tenant=? AND s.kind='cash' AND s.seq>? ORDER BY s.seq`).all(tenant,cursor)
      const totals=reconcile(opening,[...moves.map(m=>Number(m.delta)),-expenses],value)
      auditChange(db,session,"shift",id,reason,{...details,...totals,state:totals.difference?"review":"closed"})
    } else if (kind==="review" && state==="review") {
      auditChange(db,session,"shift",id,reason,{...details,state:"closed"})
    } else throw Error("Shift conflict")
    return {ok:true}
  })
}
