import {casablanca} from "./calendar.ts"
import type {DatabaseSync} from "node:sqlite"
import {operator,transaction,auditChange,type Session} from "./store.ts"
import {parsePreparation} from "./checkout.ts"
import {cents,fields,text} from "./validation.ts"
import {basket} from "./sale.ts"
import {drawerClosed} from "./drawer.ts"

// Called under the same write transaction as the draft or direct sale.
export function nextNumber(db:DatabaseSync,tenant:string) {
  return Number(db.prepare(`INSERT INTO order_numbers VALUES (?,1)
    ON CONFLICT(tenant) DO UPDATE SET last=last+1 RETURNING last`).get(tenant)!.last)
}

export function openOrders(db:DatabaseSync,session:Session) {
  const owner=operator(db,session).role==="owner"
  return db.prepare(`SELECT q.id ticketId,q.number,q.at,q.version,q.draft,coalesce(a.name,q.operator) cashier
    FROM order_queue q LEFT JOIN accounts a ON a.tenant=q.tenant AND a.id=q.operator
    WHERE q.tenant=? AND (? OR q.operator=?) ORDER BY q.number`)
    .all(session.tenant,Number(owner),session.user).map(({draft,...r})=>({...r,local:casablanca(r.at),...JSON.parse(String(draft))}))
}

export function hold(db:DatabaseSync,session:Session,input:unknown) {
  const {tenant,user}=session
  if (operator(db,session).role!=="cashier") throw Error("Forbidden")
  const data=fields(input,["ticketId","version","lines","preparation","discount","reason","discard"])
  const id=text(data.ticketId),version=cents(data.version)
  return transaction(db,()=>{
    const existing=db.prepare("SELECT * FROM order_queue WHERE tenant=? AND id=?").get(tenant,id)
    if (existing && existing.operator!==user) throw Error("Forbidden")
    if (data.discard===true) {
      if (!existing && db.prepare(`SELECT seq FROM changes WHERE tenant=? AND operator=? AND kind='discard'
        AND reference=? AND json_extract(details,'$.version')=?`).get(tenant,user,id,version)) return {discarded:true}
      if (!existing || version!==existing.version) throw Error("Order conflict")
      db.prepare("DELETE FROM order_queue WHERE tenant=? AND id=?").run(tenant,id)
      auditChange(db,session,"discard",id,"Discard",{number:existing.number,version})
      return {discarded:true}
    }
    if (drawerClosed(db,tenant) || db.prepare("SELECT id FROM tickets WHERE tenant=? AND id=?").get(tenant,id) ||
        db.prepare("SELECT seq FROM changes WHERE tenant=? AND kind='discard' AND reference=?").get(tenant,id)) throw Error("Order conflict")
    if (!Array.isArray(data.lines) || data.lines.length>500) throw Error("Invalid lines")
    const products=basket(data.lines.map(line=>{
      if (!Array.isArray(line) || line.length!==2) throw Error("Invalid line")
      return {sku:text(line[0]),quantity:cents(line[1])}
    }))
    const prep=parsePreparation(data.preparation)
    if (prep.extras.some(sku=>!products.has(sku))) throw Error("Invalid extra")
    const lookup=db.prepare("SELECT price FROM menu WHERE tenant=? AND sku=?")
    let total=0
    for (const [sku,count] of products) {
      const item=lookup.get(tenant,sku)
      if (!item) throw Error("Invalid item")
      total=cents(total+count*Number(item.price))
    }
    const discount=data.discount===""?"":text(data.discount)
    if (discount && !/^\d{1,12}([.,]\d{1,2})?$/.test(discount)) throw Error("Invalid discount")
    const draft={lines:[...products],preparation:prep,discount,reason:data.reason===""?"":text(data.reason)}
    const serialized=JSON.stringify(draft)
    const at=String(existing?.at??new Date().toISOString())
    const number=Number(existing?.number??nextNumber(db,tenant))
    const result={ticketId:id,at,local:casablanca(at),number,version:version+1,...draft}
    if (existing?.version===version+1 && existing.draft===serialized) return result
    if ((existing?.version??0)!==version) throw Error("Order conflict")
    db.prepare(`INSERT INTO order_queue VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(tenant,id) DO UPDATE SET version=excluded.version,draft=excluded.draft`)
      .run(tenant,id,user,number,at,result.version,serialized)
    auditChange(db,session,"order",id,existing?"Update":"Hold",{number,version:result.version})
    return result
  })
}
