import {allowed,amount,type Operator} from "./sale.ts"
import type {Ticket} from "./checkout.ts"

export type Actor = {id:string,role:Operator}
export type Adjustment = {value:number,reason:string}
export type Action = ({kind:"refund"} & Adjustment) | {kind:"cancel"|"openDrawer",reason:string}
export type Audit = {
  operator:string, at:string, reason:string, ticketId:string|null,
  kind:Action["kind"]|"discount", value:number, cash:number
}

export function evidence(actor:Actor,kind:Audit["kind"],reason:string,ticketId:string|null,value=0):Audit {
  if (!actor.id.trim() || !allowed(actor.role,kind) || !reason.trim()) throw Error("Invalid action")
  return {operator:actor.id,at:new Date().toISOString(),reason,ticketId,kind,value,
    cash:kind==="refund" ? -value : 0}
}

// Cancellation records order status only. Refunds and physical returns are separate.
export function act(actor:Actor,action:Action,ticket?:Ticket,history:readonly Audit[]=[]):Audit {
  const id = ticket?.receipt.ticketId ?? null
  if (action.kind==="openDrawer") return evidence(actor,action.kind,action.reason,id)
  if (!ticket) throw Error("Ticket required")
  const events = history.filter(event=>event.ticketId===id)
  if (action.kind==="cancel") {
    if (events.some(event=>event.kind==="cancel")) throw Error("Already cancelled")
    return evidence(actor,action.kind,action.reason,id)
  }
  if (action.kind!=="refund") throw Error("Unknown action")
  const remaining = events.reduce((balance,event)=>balance+event.cash,ticket.receipt.total)
  if (!amount(action.value) || action.value>remaining) throw Error("Invalid refund")
  return evidence(actor,action.kind,action.reason,id,action.value)
}
