import {usage,capacity} from "./ingredients.ts"
import {composition,comboCost,recipes,bundleCost} from "./combos.ts"
import {casablanca} from "./calendar.ts"
import {requireCapacity} from "./plans.ts"
import type {DatabaseSync} from "node:sqlite"
import {auditChange,operator,transaction,type Session} from "./store.ts"
import {fields,cents,text} from "./validation.ts"

const products = "SELECT sku,name,price,cost,CASE WHEN tracked THEN stock END stock,available,category,version FROM menu JOIN product_meta USING(tenant,sku) WHERE tenant=?"

function listings(db:DatabaseSync,tenant:string,owner:boolean) {
  const all=recipes(db,tenant)
  const links=usage(db,tenant)
  const rows=db.prepare(products+" ORDER BY category,name").all(tenant) as {
    sku:string,name:string,price:number,cost:number,stock:number|null,available:number,category:string,version:number
  }[]
  return rows.map(row=>{
    const items=all.get(String(row.sku))
    const {cost,...rest}=row
    const plain={...rest,available:!!row.available}
    const cap=capacity(links,items??[{sku:row.sku,quantity:1}])
    if(!items) {
      if(cap===null) return owner?{...plain,cost}:plain
      const remaining=Math.min(plain.stock??cap,cap)
      return owner?{...plain,cost,capacity:remaining}:{...plain,stock:remaining}
    }
    const parts=items.map(({sku,quantity})=>({sku,quantity}))
    if(owner) return {...plain,cost:bundleCost(items),parts}
    const limits=items.filter(p=>p.tracked).map(p=>Math.floor(p.stock/p.quantity))
    if(cap!==null) limits.push(cap)
    return {...plain,parts,available:plain.available && items.every(p=>p.available),
      stock:limits.length?Math.min(...limits):null}
  })
}

export function menu(db:DatabaseSync,tenant:string) {
  return listings(db,tenant,false)
}

export function catalog(db:DatabaseSync,session:Session) {
  if (operator(db,session).role!=="owner") throw Error("Forbidden")
  return listings(db,session.tenant,true)
}

export function saveProduct(db:DatabaseSync,session:Session,input:unknown) {
  const data = fields(input,["sku","name","category","price","cost","stock","version","reason","available","parts"])
  const sku = text(data.sku).trim()
  const name = text(data.name).trim()
  const category = text(data.category).trim()
  const reason = text(data.reason).trim()
  const price = cents(data.price),tracked = data.stock!=null
  const stock = tracked?cents(data.stock):0
  if (data.available!==undefined && typeof data.available!=="boolean") throw Error("Invalid availability")
  const version = cents(data.version)
  const {tenant} = session
  return transaction(db,()=>{
    if (operator(db,session).role!=="owner") throw Error("Forbidden")
    const lookup = db.prepare(products+" AND sku=?")
    const before = lookup.get(tenant,sku)
    if ((before?.version??0)!==version) throw Error("Product conflict")
    const parts=composition(db,tenant,sku,data.parts)
    if(parts.length && (tracked || (before && before.stock!==null))) throw Error("Invalid combo stock")
    const cost=parts.length?comboCost(db,tenant,parts):cents(data.cost)
    const linked=db.prepare("SELECT 1 FROM dish_ingredients WHERE tenant=? AND sku=? LIMIT 1").get(tenant,sku)
    if(linked && parts.length) throw Error("Invalid combo recipe")
    if (before && before.stock!==null && data.stock===undefined) throw Error("Invalid stock mode")
    if (before) {
      db.prepare("UPDATE menu SET name=?,price=?,cost=?,stock=? WHERE tenant=? AND sku=?")
        .run(name,price,cost,stock,tenant,sku)
    } else {
      requireCapacity(db,tenant,"products")
      db.prepare("INSERT INTO menu VALUES (?,?,?,?,?,?)").run(tenant,sku,name,price,cost,stock)
    }
    db.prepare("UPDATE product_meta SET category=?,tracked=?,available=? WHERE tenant=? AND sku=?").run(category,Number(tracked),Number(data.available??before?.available??true),tenant,sku)
    if(data.parts!==undefined) {
      db.prepare("DELETE FROM combo_parts WHERE tenant=? AND combo=?").run(tenant,sku)
      const add=db.prepare("INSERT INTO combo_parts VALUES (?,?,?,?)")
      for(const p of parts) add.run(tenant,sku,p.sku,p.quantity)
    }
    // Reject a component edit if an affected meal would overflow exact centimes.
    if(before && before.cost!==cost){
      const parents=db.prepare("SELECT combo FROM combo_parts WHERE tenant=? AND sku=?").all(tenant,sku)
      for(const row of parents) {
        const parent=String(row.combo)
        bundleCost(recipes(db,tenant,parent).get(parent)!)
      }
    }
    const after:Record<string,unknown>={...lookup.get(tenant,sku)!,...(parts.length?{parts}:{})}
    auditChange(db,session,"product",sku,reason,{before:before??null,after})
    if (tracked && (!before || before.stock!==stock)) {
      auditChange(db,session,"stock",sku,reason,{delta:stock-Number(before?.stock??0),balance:stock,name})
    }
    return {...after,available:!!after?.available}
  })
}

export function stockHistory(db:DatabaseSync,session:Session) {
  if (operator(db,session).role!=="owner") throw Error("Forbidden")
  return db.prepare(`SELECT c.reference sku,c.at,c.reason,c.details,coalesce(a.name,c.operator) operator FROM changes c
    LEFT JOIN accounts a ON c.tenant=a.tenant AND c.operator=a.id
    WHERE c.tenant=? AND c.kind='stock' ORDER BY c.seq DESC`).all(session.tenant)
    .map(({details,...entry})=>({...entry,local:casablanca(entry.at),...JSON.parse(String(details))}))
}

// A refill is additive. A concurrent sale or repeat submission invalidates the old version.
export function refill(db:DatabaseSync,session:Session,input:unknown) {
  const data=fields(input,["sku","quantity","version","reason"])
  const quantity=cents(data.quantity)
  if (!quantity) throw Error("Invalid quantity")
  const item=db.prepare(products+" AND sku=?").get(session.tenant,text(data.sku))
  if (!item || item.stock===null || item.version!==cents(data.version)) throw Error("Product conflict")
  return saveProduct(db,session,{...item,available:!!item.available,stock:cents(Number(item.stock)+quantity),reason:data.reason})
}
