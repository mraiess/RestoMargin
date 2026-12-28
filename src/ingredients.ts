import type {DatabaseSync} from "node:sqlite"
import {auditChange,operator,transaction,type Session} from "./store.ts"
import {fields,cents,text} from "./validation.ts"
import {casablanca} from "./calendar.ts"

type Use={sku:string,name:string,amount:number,units:number,unit:string}
function owner(db:DatabaseSync,s:Session){
  if(operator(db,s).role!=="owner") throw Error("Forbidden")
}
export function usage(db:DatabaseSync,tenant:string){
  const parts=db.prepare(`SELECT d.sku,d.name,d.amount,i.units,i.unit
    FROM dish_ingredients d JOIN ingredients i USING(tenant,name) WHERE d.tenant=?`).all(tenant) as Use[]
  const links=new Map<string,Use[]>()
  for(const p of parts){
    if(!links.has(p.sku)) links.set(p.sku,[])
    links.get(p.sku)!.push(p)
  }
  return links
}

export function inventory(db:DatabaseSync,s:Session){
  owner(db,s)
  const items=db.prepare("SELECT name,unit,units,version FROM ingredients WHERE tenant=? ORDER BY name").all(s.tenant)
  const movements=db.prepare(`SELECT at,reference,details,reason FROM changes WHERE tenant=? AND kind='ingredient'
    ORDER BY seq DESC LIMIT 100`).all(s.tenant).map(r=>({local:casablanca(r.at),name:r.reference,reason:r.reason,...JSON.parse(String(r.details))}))
  return {items,links:[...usage(db,s.tenant).values()].flat(),movements}
}

// Recipe edits invalidate old quotes without touching prices or costs.
function revise(db:DatabaseSync,tenant:string,sku:string){
  db.prepare(`UPDATE product_meta SET version=version+1 WHERE tenant=?
    AND (sku=? OR sku IN (SELECT combo FROM combo_parts WHERE tenant=? AND sku=?))`).run(tenant,sku,tenant,sku)
}
export function ingredient(db:DatabaseSync,s:Session,input:unknown){
  owner(db,s)
  const d=fields(input,["name","unit","units","version","mode","reason"])
  const {tenant}=s,name=text(d.name).trim(),unit=text(d.unit),units=cents(d.units),version=cents(d.version)
  const reason=text(d.reason).trim()
  if(!["pc","g","ml"].includes(unit) || (d.mode!=="set" && d.mode!=="add") || (d.mode==="add" && !units)) throw Error("Invalid ingredient")
  return transaction(db,()=>{
    const old=db.prepare("SELECT * FROM ingredients WHERE tenant=? AND name=?").get(tenant,name)
    if((old?.version??0)!==version || (old && old.unit!==unit) || (!old && d.mode==="add")) throw Error("Ingredient conflict")
    const balance=cents(units+(d.mode==="add"?Number(old!.units):0))
    db.prepare(`INSERT INTO ingredients(tenant,name,unit,units) VALUES (?,?,?,?)
      ON CONFLICT(tenant,name) DO UPDATE SET units=excluded.units,version=version+1`).run(tenant,name,unit,balance)
    auditChange(db,s,"ingredient",name,reason,{unit,delta:balance-Number(old?.units??0),balance})
    return {ok:true}
  })
}
export function recipe(db:DatabaseSync,s:Session,input:unknown){
  owner(db,s)
  const d=fields(input,["sku","version","parts"])
  const {tenant}=s,sku=text(d.sku),parts=d.parts
  if(!Array.isArray(parts) || parts.length>100) throw Error("Invalid recipe")
  return transaction(db,()=>{
    const dish=db.prepare(`SELECT version FROM product_meta WHERE tenant=? AND sku=?
      AND NOT EXISTS(SELECT 1 FROM combo_parts WHERE tenant=? AND combo=?)`).get(tenant,sku,tenant,sku)
    if(!dish || dish.version!==cents(d.version)) throw Error("Product conflict")
    const prior=usage(db,tenant).get(sku)??[]
    db.prepare("DELETE FROM dish_ingredients WHERE tenant=? AND sku=?").run(tenant,sku)
    const used=new Set<string>()
    for(const p of parts){
      const data=fields(p,["name","amount"]),name=text(data.name),amount=cents(data.amount)
      if(!amount || used.has(name) || !db.prepare("SELECT 1 FROM ingredients WHERE tenant=? AND name=?").get(tenant,name)) throw Error("Invalid recipe")
      used.add(name)
      db.prepare("INSERT INTO dish_ingredients VALUES (?,?,?,?)").run(tenant,sku,name,amount)
    }
    revise(db,tenant,sku)
    auditChange(db,s,"recipe",sku,"Recipe",{prior,parts})
    return {ok:true}
  })
}

function demand(links:Map<string,Use[]>,lines:Iterable<{sku:string,quantity:number}>){
  const all=new Map<string,{part:Use,qty:number}>()
  for(const line of lines) for(const part of links.get(line.sku)??[]){
    const qty=cents((all.get(part.name)?.qty??0)+line.quantity*part.amount)
    all.set(part.name,{part,qty})
  }
  return all
}
export function capacity(links:Map<string,Use[]>,lines:{sku:string,quantity:number}[]){
  const limits=[...demand(links,lines).values()].map(({part,qty})=>Math.floor(part.units/qty))
  return limits.length?Math.min(...limits):null
}
// Called within the checkout transaction, after combining single and bundled dishes.
export function consume(db:DatabaseSync,s:Session,lines:{sku:string,quantity:number}[],ticketId:string){
  const all=demand(usage(db,s.tenant),lines)
  for(const {part,qty} of all.values()){
    if(qty>part.units) throw Error("Insufficient stock")
    const balance=part.units-qty
    db.prepare("UPDATE ingredients SET units=?,version=version+1 WHERE tenant=? AND name=?").run(balance,s.tenant,part.name)
    auditChange(db,s,"ingredient",part.name,"Vente",{ticketId,unit:part.unit,delta:-qty,balance})
  }
}
