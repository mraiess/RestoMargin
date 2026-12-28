import type {DatabaseSync} from "node:sqlite"
import {fields,text,cents} from "./validation.ts"
import {transaction,operator,auditChange,type Session} from "./store.ts"
import {usage,capacity} from "./ingredients.ts"
import {menu} from "./catalog.ts"

type Config={brand?:{accent:string,logo:string,footer:string},rules:string[][],version:number}
export function settings(db:DatabaseSync,tenant:string):Config{
  const saved=db.prepare("SELECT seq,details FROM changes WHERE tenant=? AND kind='preferences' AND reference='site' ORDER BY seq DESC LIMIT 1").get(tenant)
  return saved?{...JSON.parse(String(saved.details)),version:saved.seq}:{version:0,rules:[]}
}
export function configure(db:DatabaseSync,s:Session,input:unknown){
  if(operator(db,s).role!=="owner") throw Error("Forbidden")
  const {version,logo,accent,footer,rules}=fields(input,["version","logo","accent","footer","rules"])
  if(typeof logo!=="string" || logo.length>46000 || (logo && !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(logo)) ||
    !["pine","berry","ocean","plum","clay"].includes(text(accent)) || !Array.isArray(rules) || rules.length>32) throw Error("Invalid preferences")
  if(logo){
    const bytes=Buffer.from(logo.split(",")[1],"base64")
    if(bytes.length<24 || bytes.readUInt32BE(16)>160 || bytes.readUInt32BE(20)>160) throw Error("Invalid logo")
  }
  const brand={accent,logo,footer:footer===""?"":text(footer).trim()}
  return transaction(db,()=>{
    if(settings(db,s.tenant).version!==cents(version)) throw Error("Product conflict")
    const known=db.prepare("SELECT 1 FROM menu WHERE tenant=? AND sku=?")
    for(const pair of rules) if(!Array.isArray(pair) || pair.length!==2 || pair[0]===pair[1] ||
      pair.some(sku=>!known.get(s.tenant,text(sku)))) throw Error("Invalid pairing")
    auditChange(db,s,"preferences","site","Brand",{brand,rules})
    return {ok:true}
  })
}

// Evaluate rules in the manager's order. Only a product code reaches checkout.
export function suggest(db:DatabaseSync,tenant:string,input:unknown){
  const {lines}=fields(input,["lines"])
  if(!Array.isArray(lines)||lines.length>500) throw Error("Invalid lines")
  const products=menu(db,tenant)
  const links=usage(db,tenant)
  const counts=new Map<string,number>()
  const ordered=new Set<string>()
  for(const line of lines){
    if(!Array.isArray(line)||line.length!==2 || !cents(line[1])) throw Error("Invalid line")
    const sku=text(line[0])
    const item=products.find(p=>p.sku===sku)
    if(!item?.available) return {sku:null}
    ordered.add(sku)
    for(const child of "parts" in item?item.parts:[{sku,quantity:1}])
      counts.set(child.sku,cents((counts.get(child.sku)??0)+child.quantity*line[1]))
  }
  for(const [main,sku] of settings(db,tenant).rules){
    if(!ordered.has(main) || counts.has(sku) || ordered.has(sku)) continue
    const item=products.find(p=>p.sku===sku)
    if(!item?.available || item.stock===0) continue
    const totals=new Map(counts)
    for(const p of "parts" in item?item.parts:[{sku,quantity:1}]) totals.set(p.sku,(totals.get(p.sku)??0)+p.quantity)
    if(products.some(p=>p.stock!==null && (totals.get(p.sku)??0)>p.stock)) continue
    if(capacity(links,[...totals].map(([sku,quantity])=>({sku,quantity})))!==0) return {sku}
  }
  return {sku:null}
}
