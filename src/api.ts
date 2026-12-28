import {hold,openOrders} from "./orders.ts"
import {fields,text,cents,reply} from "./validation.ts"
import {pending} from "./sync.ts"
import {report} from "./report.ts"
import type {DatabaseSync} from "node:sqlite"
import {operator,record,sell,type Session} from "./store.ts"
import {allowed} from "./sale.ts"
import {parsePreparation,type Order} from "./checkout.ts"
import type {Action} from "./actions.ts"

function parseOrder(input:unknown):Order {
  const {lines,tender,ticketId,discount,preparation,orderVersion} = fields(input,["lines","tender","ticketId","discount","preparation","orderVersion"])
  if (!Array.isArray(lines) || lines.length>500) throw Error("Invalid lines")
  const order:Order = {ticketId:text(ticketId),tender:cents(tender),lines:lines.map(line=>{
    const {sku,quantity,version} = fields(line,["sku","quantity","version"])
    return {sku:text(sku),quantity:cents(quantity),version:version===undefined?undefined:cents(version)}
  })}
  if (orderVersion!==undefined) order.orderVersion=cents(orderVersion)
  if (preparation!==undefined) order.preparation=parsePreparation(preparation)
  if (discount!==undefined) {
    const {value,reason} = fields(discount,["value","reason"])
    order.discount = {value:cents(value),reason:text(reason)}
  }
  return order
}
function parseAction(input:unknown):Action {
  const {kind,value,reason} = fields(input,["kind","value","reason"])
  if (kind==="refund") return {kind,value:cents(value),reason:text(reason)}
  if ((kind==="cancel" || kind==="openDrawer") && value===undefined) return {kind,reason:text(reason)}
  throw Error("Invalid action")
}

export function api(db:DatabaseSync,sessions:ReadonlyMap<string,Session>) {
  return async (request:Request)=>{
    const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1]
    const session = token && sessions.get(token)
    if (!session) return reply({error:"Unauthorized"},401)
    const path = new URL(request.url).pathname
    try {
      const actor = operator(db,session)
      if (request.method==="GET" && path==="/api/session") {
        if (actor.role==="owner") return reply({role:actor.role})
        const origin = db.prepare("SELECT id FROM origin").get()!.id
        const recoveryKey = JSON.stringify([origin,session.tenant,actor.id])
        return reply({role:actor.role,pending:pending(db,session.tenant),recoveryKey,orders:openOrders(db,session)})
      }
      if (session.reportOnly && (path!=="/api/report" || request.method!=="GET")) return reply({error:"Forbidden"},403)
      if (path==="/api/orders") {
        if (request.method==="GET") return reply(openOrders(db,session))
        if (request.method==="POST" && request.headers.get("content-type")?.startsWith("application/json")) return reply(hold(db,session,await request.json()))
        return reply({},405)
      }
      if (request.method==="GET" && path==="/api/menu") {
        return reply(db.prepare("SELECT sku,name,price,stock FROM menu WHERE tenant=? ORDER BY sku").all(session.tenant))
      }
      if (path==="/api/report" && !allowed(actor.role,"readRevenue")) return reply({error:"Forbidden"},403)
      if (request.method==="GET" && path==="/api/report") return reply(report(db,session))
      if (request.method==="POST" && ["/api/checkout","/api/actions"].includes(path)) {
        if (request.headers.get("content-type")?.split(";")[0]!=="application/json") return reply({},415)
        const raw = await request.text()
        if (raw.length>65536) return reply({},413)
        const input = JSON.parse(raw)
        if (path==="/api/checkout") {
          const receipt=sell(db,session,parseOrder(input))
          const tracking=db.prepare("SELECT tracking FROM kitchen WHERE tenant=? AND ticket=?").get(session.tenant,receipt.ticketId)?.tracking
          return reply({...receipt,tracking})
        }
        const {action,ticketId,eventId} = fields(input,["action","ticketId","eventId"])
        return reply(record(db,session,text(eventId),parseAction(action),ticketId===undefined?undefined:text(ticketId)))
      }
      return reply({error:"Not found"},404)
    } catch(error) {
      const message = (error as Error).message
      if (message==="Forbidden") return reply({error:message},403)
      if (/conflict$|^Insufficient stock|^Already cancelled/.test(message)) return reply({error:message},409)
      if (error instanceof SyntaxError || /^(Invalid |Unknown |Empty |Ticket required|Insufficient cash)/.test(message)) {
        return reply({error:"Invalid request"},400)
      }
      return reply({error:"Service unavailable"},503)
    }
  }
}
