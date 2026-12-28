import {evidence,type Actor,type Adjustment} from "./actions.ts"
import {amount, basket, cashSale, type Product, type Line} from "./sale.ts"

import {fields,text} from "./validation.ts"

export type Preparation={channel:"dineIn"|"takeaway",extras:string[],without:string,note:string}

export function parsePreparation(input:unknown):Preparation {
  const {channel,extras,without,note}=fields(input,["channel","extras","without","note"])
  if ((channel!=="dineIn" && channel!=="takeaway") || !Array.isArray(extras) || extras.length>500) throw Error("Invalid preparation")
  const ids=extras.map(text).sort()
  if (new Set(ids).size!==ids.length) throw Error("Invalid extras")
  return {channel,extras:ids,without:without===""?"":text(without).trim(),note:note===""?"":text(note).trim()}
}

export type Order = {orderVersion?:number,preparation?:Preparation,ticketId:string, lines:(Line & {version?:number})[], tender:number, discount?:Adjustment}
export type Ticket = {
  key:string
  receipt:ReturnType<typeof cashSale>["receipt"] & {ticketId:string,preparation?:Preparation,number?:number,startedAt?:string}
}

// Caller looks up the ticket and persists new postings in the same transaction.
export function checkout(catalog:ReadonlyMap<string,Product>, order:Order, saved?:Ticket, actor?:Actor) {
  const {ticketId,lines,tender} = order
  if (typeof ticketId !== "string" || !ticketId.trim()) throw Error("Invalid ticket ID")
  const items = [...basket(lines)].sort(([a],[b])=>a<b ? -1 : a>b ? 1 : 0)
  const discount = order.discount
  if (discount && (!actor || !amount(discount.value))) throw Error("Invalid discount")
  const preparation=order.preparation===undefined?undefined:parsePreparation(order.preparation)
  const purchased=new Set(items.map(([sku])=>sku))
  if (preparation?.extras.some(sku=>!purchased.has(sku))) throw Error("Invalid extra")
  // Preserve the original identity format for outstanding tickets from earlier builds.
  const identity:unknown[]=[ticketId,items,amount(tender),discount?.value,discount?.reason]
  if (preparation) identity.push(preparation)
  const key=JSON.stringify(identity)
  if (saved) {
    if (key !== saved.key) throw Error("Ticket conflict")
    return {catalog,ticket:saved,posting:null,audit:null}
  }
  const audit = discount && actor ? evidence(actor,"discount",discount.reason,ticketId,discount.value) : null
  const sale = cashSale(catalog,lines,tender,discount?.value)
  return {catalog:sale.catalog,ticket:{key,receipt:{ticketId,...sale.receipt,...(preparation?{preparation}:{})}},posting:sale.internal,audit}
}
