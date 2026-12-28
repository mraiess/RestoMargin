import type {DatabaseSync} from "node:sqlite"
import type {Product} from "./sale.ts"
import {cents,fields,text} from "./validation.ts"

export type Part={sku:string,quantity:number}
type Component=Part & Omit<Product,"price">
export function composition(db:DatabaseSync,tenant:string,sku:string,input:unknown){
  const old=db.prepare("SELECT sku,quantity FROM combo_parts WHERE tenant=? AND combo=?").all(tenant,sku)
  if(input===undefined) return old as Part[]
  if(!Array.isArray(input) || input.length>30) throw Error("Invalid combo")
  if(input.length && db.prepare("SELECT 1 FROM combo_parts WHERE tenant=? AND sku=?").get(tenant,sku)) throw Error("Invalid component")
  const used=new Set<string>()
  const parts=input.map(raw=>{
    const p=fields(raw,["sku","quantity"])
    const item=text(p.sku),quantity=cents(p.quantity)
    if(!quantity || quantity>100 || item===sku || used.has(item) ||
      db.prepare("SELECT 1 FROM combo_parts WHERE tenant=? AND combo=?").get(tenant,item)) throw Error("Invalid component")
    used.add(item)
    return {sku:item,quantity}
  })
  if(parts.length && parts.reduce((n,p)=>n+p.quantity,0)<2) throw Error("Invalid combo")
  return parts
}
export function comboCost(db:DatabaseSync,tenant:string,parts:Part[]){
  const item=db.prepare("SELECT cost FROM menu WHERE tenant=? AND sku=?")
  return parts.reduce((sum,p)=>cents(sum+p.quantity*Number(item.get(tenant,p.sku)?.cost)),0)
}
export function recipes(db:DatabaseSync,tenant:string,sku?:string) {
  const rows=db.prepare(`SELECT c.combo,c.sku,c.quantity,m.name,m.cost,m.stock,p.tracked,p.available
    FROM combo_parts c JOIN menu m USING(tenant,sku) JOIN product_meta p USING(tenant,sku)
    WHERE c.tenant=? ${sku===undefined?"":"AND c.combo=?"} ORDER BY c.rowid`).all(...(sku===undefined?[tenant]:[tenant,sku]))
  const combos=new Map<string,Component[]>()
  for(const row of rows){
    const name=String(row.combo),items=combos.get(name)??[]
    items.push(row as Component)
    combos.set(name,items)
  }
  return combos
}
export function bundleCost(parts:Component[]){
  return parts.reduce((sum,p)=>cents(sum+p.quantity*p.cost),0)
}
export function prepForSale(menu:Map<string,Product>,parts:ReturnType<typeof recipes>,items:Part[],extras:string[]){
  const demand=new Map<string,{product:Omit<Product,"price">,qty:number}>()
  const prepItems=[]
  for(const line of items){
    const children=parts.get(line.sku)
    for(const part of children??[{...menu.get(line.sku)!,sku:line.sku,quantity:1}]){
      if(!part.available) throw Error("Product conflict")
      const quantity=cents(line.quantity*part.quantity)
      prepItems.push({name:part.name,quantity,extra:extras.includes(line.sku)})
      const qty=cents((demand.get(part.sku)?.qty??0)+quantity)
      if(part.tracked && qty>part.stock) throw Error("Insufficient stock")
      demand.set(part.sku,{product:part,qty})
    }
  }
  return {demand,prepItems}
}
