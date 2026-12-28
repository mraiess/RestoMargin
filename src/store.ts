import {consume} from "./ingredients.ts"
import {recipes,prepForSale,bundleCost} from "./combos.ts"
import {sendToKitchen} from "./kitchen.ts"
import {nextNumber} from "./orders.ts"
import {requireDrawer} from "./drawer.ts"
import {DatabaseSync} from "node:sqlite"
import {readFileSync} from "node:fs"
import {checkout,type Order,type Ticket} from "./checkout.ts"
import {act,type Actor,type Audit,type Action} from "./actions.ts"
import type {Product} from "./sale.ts"

export type Session = {tenant:string,user:string,reportOnly?:boolean}

export function transaction<T>(db:DatabaseSync,operation:()=>T) {
  db.exec("BEGIN IMMEDIATE")
  try {
    const result = operation()
    db.exec("COMMIT")
    return result
  } catch (error) {
    db.exec("ROLLBACK")
    throw error
  }
}

export function openStore(path:string) {
  const db = new DatabaseSync(path)
  try {
    db.exec("PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON")
    transaction(db,()=>{
      const version = Number(db.prepare("PRAGMA user_version").get()!.user_version)
      const migrations = ["001","002","003","004","005","006","007","008","009","010","011","012","013","014","015","016","017","018"]
      if (version>migrations.length) throw Error("Newer database version")
      for (const file of migrations.slice(version)) {
        db.exec(readFileSync(new URL("./migrations/"+file+".sql",import.meta.url),"utf8"))
      }
      db.exec("PRAGMA user_version="+migrations.length)
    })
    return db
  } catch(error) {
    db.close()
    throw error
  }
}

export function operator(db:DatabaseSync,{tenant,user}:Session):Actor {
  const row = db.prepare("SELECT role FROM users LEFT JOIN accounts USING(tenant,id) WHERE tenant=? AND id=? AND coalesce(enabled,1)=1").get(tenant,user)
  if (!row) throw Error("Forbidden")
  return {id:user,role:row.role as Actor["role"]}
}

function findTicket(db:DatabaseSync,tenant:string,id:string):Ticket|undefined {
  const row = db.prepare("SELECT snapshot FROM tickets WHERE tenant=? AND id=?").get(tenant,id)
  if (row) return JSON.parse(String(row.snapshot))
}

export function sell(db:DatabaseSync,session:Session,order:Order) {
  return transaction(db,()=>{
    const actor = operator(db,session)
    const {tenant} = session
    const {ticketId} = order
    const saved = findTicket(db,tenant,ticketId)
    const menu = new Map<string,Product>()
    const parts:ReturnType<typeof recipes>=saved?new Map():recipes(db,tenant)
    if (!saved) {
      const lookup = db.prepare("SELECT name,price,cost,stock,tracked,available,version FROM menu JOIN product_meta USING(tenant,sku) WHERE tenant=? AND sku=?")
      for (const {sku,version} of order.lines) {
        const product = lookup.get(tenant,sku)
        if (version!==undefined && product?.version!==version) throw Error("Product conflict")
        if (product && parts.has(sku)) product.cost=bundleCost(parts.get(sku)!)
        if (product) menu.set(sku,product as Product)
      }
    }
    const result = checkout(menu,order,saved,actor)
    const {posting} = result
    const ticket:Ticket=result.ticket
    if (!posting) return ticket.receipt
    const active=db.prepare("SELECT * FROM order_queue WHERE tenant=? AND id=?").get(tenant,ticketId)
    if (active?.version!==order.orderVersion || (active && active.operator!==actor.id) ||
        db.prepare("SELECT seq FROM changes WHERE tenant=? AND kind='discard' AND reference=?").get(tenant,ticketId)) throw Error("Order conflict")
    requireDrawer(db,session)
    ticket.receipt.number=Number(active?.number??nextNumber(db,tenant))
    if (active) {
      ticket.receipt.startedAt=String(active.at)
      db.prepare("DELETE FROM order_queue WHERE tenant=? AND id=?").run(tenant,ticketId)
    }
    const update = db.prepare("UPDATE menu SET stock=? WHERE tenant=? AND sku=?")
    const {demand,prepItems}=prepForSale(menu,parts,ticket.receipt.items,ticket.receipt.preparation?.extras??[])
    consume(db,session,[...demand].map(([sku,{qty}])=>({sku,quantity:qty})),ticketId)
    for (const [sku,{product,qty}] of demand) {
      if (!product.tracked) continue
      const balance=product.stock-qty
      update.run(balance,tenant,sku)
      auditChange(db,session,"stock",sku,"Vente",{ticketId,delta:-qty,balance,name:product.name})
    }
    db.prepare("INSERT INTO tickets VALUES (?,?,?,?,?,?)")
      .run(tenant,ticketId,actor.id,new Date().toISOString(),JSON.stringify({...ticket,prepItems:ticket.receipt.items.some(p=>parts.has(p.sku))?prepItems:undefined,costs:ticket.receipt.items.map(line=>menu.get(line.sku)!.cost*line.quantity)}),posting.cost)
    sendToKitchen(db,tenant,ticketId,ticket.receipt.number)
    db.prepare("INSERT INTO cash VALUES (?,?,?,?)")
      .run(tenant,ticketId,"sale:"+ticketId,posting.drawerIncrease)
    if (result.audit) append(db,tenant,"discount:"+ticketId,result.audit)
    return ticket.receipt
  })
}

function append(db:DatabaseSync,tenant:string,id:string,event:Audit) {
  db.prepare("INSERT INTO audit VALUES (?,?,?,?,?)")
    .run(tenant,id,event.ticketId,event.operator,JSON.stringify(event))
  if (event.cash) {
    db.prepare("INSERT INTO cash VALUES (?,?,?,?)").run(tenant,event.ticketId,id,event.cash)
  }
}

export function record(db:DatabaseSync,session:Session,eventId:string,action:Action,ticketId?:string):Audit {
  return transaction(db,()=>{
    if (!eventId.trim()) throw Error("Invalid event ID")
    const actor = operator(db,session)
    const {tenant} = session
    const id = "action:"+eventId
    const prior = db.prepare("SELECT event FROM audit WHERE tenant=? AND id=?").get(tenant,id)
    if (prior) {
      const event:Audit = JSON.parse(String(prior.event))
      if (event.operator!==actor.id || event.ticketId!==(ticketId??null) ||
          event.kind!==action.kind || event.reason!==action.reason ||
          event.value!==(action.kind==="refund" ? action.value : 0)) throw Error("Event conflict")
      return event
    }
    const ticket = ticketId===undefined ? undefined : findTicket(db,tenant,ticketId)
    if (ticketId!==undefined && !ticket) throw Error("Unknown ticket")
    const history = db.prepare("SELECT event FROM audit WHERE tenant=? AND ticket=?")
      .all(tenant,ticketId??null).map(row=>JSON.parse(String(row.event)))
    const event = act(actor,action,ticket,history)
    if (action.kind!=="cancel") requireDrawer(db,session)
    if(action.kind==="cancel" && ticketId) {
      db.prepare("UPDATE kitchen SET stage=4,version=version+1 WHERE tenant=? AND ticket=? AND stage<3").run(tenant,ticketId)
    }
    append(db,tenant,id,event)
    return event
  })
}

export function auditChange(db:DatabaseSync,session:Session,kind:string,reference:string,reason:string,details:unknown) {
  db.prepare("INSERT INTO changes(tenant,operator,at,kind,reference,reason,details) VALUES (?,?,?,?,?,?,?)")
    .run(session.tenant,session.user,new Date().toISOString(),kind,reference,reason,JSON.stringify(details))
}
