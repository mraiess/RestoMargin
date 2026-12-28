import type {DatabaseSync} from "node:sqlite"
import {auditChange,operator,transaction,type Session} from "./store.ts"
import {cents,fields,text} from "./validation.ts"
import {casablanca} from "./calendar.ts"

export function recordWaste(db:DatabaseSync,session:Session,input:unknown) {
  const {tenant,user}=session
  const data=fields(input,["id","sku","quantity","version","reason"])
  const id=text(data.id),sku=text(data.sku),reason=text(data.reason).trim()
  const quantity=cents(data.quantity),version=cents(data.version)
  if(!quantity) throw Error("Invalid quantity")
  return transaction(db,()=>{
    if(operator(db,session).role!=="owner") throw Error("Forbidden")
    const prior=db.prepare("SELECT details,operator,reason FROM changes WHERE tenant=? AND kind='waste' AND reference=?").get(tenant,id)
    if(prior){
      const saved=JSON.parse(String(prior.details))
      if(prior.operator!==user || saved.sku!==sku || saved.version!==version ||
        saved.quantity!==quantity || prior.reason!==reason) throw Error("Waste conflict")
      return saved
    }
    const item=db.prepare(`SELECT name,stock,cost,tracked,version FROM menu JOIN product_meta USING(tenant,sku)
      WHERE tenant=? AND sku=? AND NOT EXISTS(SELECT 1 FROM combo_parts WHERE tenant=menu.tenant AND combo=menu.sku)`).get(tenant,sku)
    if(!item || item.version!==version) throw Error("Waste conflict")
    const evidence={sku,version,quantity,name:item.name,value:cents(quantity*Number(item.cost))}
    if(item.tracked){
      const balance=Number(item.stock)-quantity
      if(balance<0) throw Error("Waste conflict")
      db.prepare("UPDATE menu SET stock=? WHERE tenant=? AND sku=?").run(balance,tenant,sku)
      auditChange(db,session,"stock",sku,reason,{delta:-quantity,balance,name:item.name,waste:id})
    }
    auditChange(db,session,"waste",id,reason,evidence)
    return evidence
  })
}

export function wasteLog(db:DatabaseSync,tenant:string){
  return db.prepare(`SELECT c.at,c.reason,c.details,coalesce(a.name,c.operator) operator
    FROM changes c LEFT JOIN accounts a ON a.tenant=c.tenant AND a.id=c.operator
    WHERE c.tenant=? AND c.kind='waste' ORDER BY c.seq DESC`).all(tenant)
    .map(({details,...row})=>({...row,local:casablanca(row.at),...JSON.parse(String(details))}))
}
