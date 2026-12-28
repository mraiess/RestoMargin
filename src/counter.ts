import type {DatabaseSync} from "node:sqlite"
import {fields,cents,text} from "./validation.ts"
import type {Session} from "./store.ts"

export function kitchenBusy(db:DatabaseSync,tenant:string,now:number){
  const latest=db.prepare("SELECT details FROM changes WHERE tenant=? AND kind='load' AND reference='kitchen' ORDER BY seq DESC LIMIT 1").get(tenant)
  return !!latest && JSON.parse(String(latest.details)).until>now
}

// Use nearby historical queue depths. With too little evidence, show no range.
export function estimate(db:DatabaseSync,tenant:string,now:number,ticket?:string){
  if(kitchenBusy(db,tenant,now) || !db.prepare("SELECT 1 FROM kitchen WHERE tenant=? AND stage IN (2,3) LIMIT 1 OFFSET 4").get(tenant)) return
  const active=db.prepare(`SELECT t.at,k.ticket FROM kitchen k JOIN tickets t ON k.tenant=t.tenant AND k.ticket=t.id
    WHERE k.tenant=? AND k.stage<2 ORDER BY t.at,k.number`).all(tenant)
  const ahead=ticket?active.findIndex(r=>r.ticket===ticket):active.length
  if(ahead<0) return
  const rows=db.prepare(`SELECT t.at,k.ready FROM tickets t JOIN kitchen k ON k.ticket=t.id AND k.tenant=t.tenant
    WHERE t.tenant=? AND k.stage IN (2,3) AND t.at>=? AND k.ready IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM audit a WHERE a.tenant=t.tenant AND a.ticket=t.id AND json_extract(a.event,'$.kind')='cancel')
    ORDER BY t.at DESC LIMIT 100`).all(tenant,new Date(now-28*86400000).toISOString())
    .map(r=>({at:Date.parse(String(r.at)),end:Date.parse(String(r.ready))}))
    .filter(r=>r.end<=now && r.end>r.at && r.end-r.at<4*3600000)
  const comparable=rows.map((r,i)=>({minutes:(r.end-r.at)/60000,
    distance:Math.abs(ahead-rows.slice(i+1).filter(p=>p.end>r.at).length)}))
    .filter(r=>r.distance<=2).sort((a,b)=>a.distance-b.distance).slice(0,20)
    .map(r=>r.minutes).sort((a,b)=>a-b)
  if(comparable.length<5) return
  const elapsed=ticket?(now-Date.parse(String(active[ahead].at)))/60000:0
  const high=Math.ceil(comparable[Math.floor(comparable.length*.8)]-elapsed)
  if(high<=0) return
  const low=Math.max(1,Math.floor(comparable[Math.floor(comparable.length*.25)]-elapsed))
  return {low,high:Math.max(low+1,high)}
}

export function bill(db:DatabaseSync,s:Session,input:unknown){
  if(input===null) return null
  const {tenant}=s
  if(typeof input==="object" && input && "paid" in input){
    const {paid}=fields(input,["paid"])
    const result=db.prepare("SELECT snapshot FROM tickets WHERE tenant=? AND operator=? AND id=?").get(tenant,s.user,text(paid))
    if(!result) throw Error("Invalid receipt")
    const {total,number,change}=JSON.parse(String(result.snapshot)).receipt
    return {paid:true,total,number,change}
  }
  const d=fields(input,["lines","channel","without","discount","tender","extras"])
  if(!Array.isArray(d.lines) || !d.lines.length || d.lines.length>500 || !Array.isArray(d.extras)) throw Error("Invalid lines")
  const extras=new Set(d.extras.map(text))
  const lookup=db.prepare("SELECT name,price,version FROM menu JOIN product_meta USING(tenant,sku) WHERE tenant=? AND sku=?")
  let sum=0
  const items=d.lines.map(p=>{
    if(!Array.isArray(p) || p.length!==3) throw Error("Invalid line")
    const sku=text(p[0]),quantity=cents(p[1])
    const item=lookup.get(tenant,sku)
    if(!item || !quantity) throw Error("Invalid product")
    if(item.version!==p[2]) throw Error("Product conflict")
    const value=cents(quantity*Number(item.price))
    sum=cents(sum+value)
    return {name:item.name,value,quantity,extra:extras.has(sku)}
  })
  const discount=cents(d.discount),total=cents(sum-discount),tender=d.tender===null?null:cents(d.tender)
  return {items,total,discount,tender,change:tender===null?null:tender-total,
    without:d.without===""?"":text(d.without),out:d.channel==="takeaway"}
}
export type Mirror={revision:number,confirmed:boolean,expires:number,bill:ReturnType<typeof bill>}
