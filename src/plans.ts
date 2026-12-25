import type {DatabaseSync} from "node:sqlite"
import {fields,text,cents} from "./validation.ts"
import {transaction} from "./store.ts"

export function planRevision(db:DatabaseSync,tenant:string) {
  return Number(db.prepare("SELECT max(revision) revision FROM subscription_events WHERE tenant=?").get(tenant)!.revision??0)
}

// The local operator and authenticated platform administrator can assign a tier. Previous events remain intact.
export function assignPlan(db:DatabaseSync,input:unknown) {
  const data=fields(input,["tenant","operator","reason","plan","previous","id","plans"])
  const tenant=text(data.tenant),operator=text(data.operator).trim(),reason=text(data.reason).trim()
  const name=text(data.plan).trim(),id=text(data.id),previous=cents(data.previous)
  if (!Array.isArray(data.plans) || !data.plans.length) throw Error("Invalid plans")
  const plans=new Map<string,{staff:number,products:number}>()
  for (const item of data.plans) {
    const plan=fields(item,["name","staff","products"])
    const label=text(plan.name).trim()
    if (plans.has(label)) throw Error("Invalid duplicate tier")
    plans.set(label,{staff:cents(plan.staff),products:cents(plan.products)})
  }
  const selected=plans.get(name)
  if (!selected) throw Error("Invalid tier")
  const {staff,products}=selected
  return transaction(db,()=>{
    if (!db.prepare("SELECT tenant FROM restaurants WHERE tenant=?").get(tenant)) throw Error("Invalid restaurant")
    const revision=cents(previous+1)
    const saved=db.prepare("SELECT * FROM subscription_events WHERE tenant=? AND id=?").get(tenant,id)
    if (saved) {
      if (saved.operator!==operator || saved.reason!==reason || saved.revision!==revision ||
          saved.plan!==name || saved.staff!==staff || saved.products!==products) throw Error("Subscription conflict")
      return {revision}
    }
    if (planRevision(db,tenant)!==previous) throw Error("Subscription conflict")
    db.prepare("INSERT INTO subscription_events VALUES (?,?,?,?,?,?,?,?,?)")
      .run(tenant,revision,id,new Date().toISOString(),operator,reason,name,staff,products)
    return {revision}
  })
}

export function planStatus(db:DatabaseSync,tenant:string) {
  const latest=db.prepare("SELECT revision,plan,staff,products FROM subscription_events WHERE tenant=? ORDER BY revision DESC LIMIT 1").get(tenant)
  const staff=Number(db.prepare(`SELECT count(*) n FROM accounts a JOIN users u USING(tenant,id)
    WHERE a.tenant=? AND a.enabled=1 AND (u.role='cashier' OR EXISTS(
      SELECT 1 FROM changes WHERE tenant=a.tenant AND kind='staff' AND reference=a.id AND reason='create'))`).get(tenant)!.n)
  const products=Number(db.prepare("SELECT count(*) n FROM menu WHERE tenant=?").get(tenant)!.n)
  const limits=latest?{name:latest.plan,staff:Number(latest.staff),products:Number(latest.products)}:null
  return {limits,revision:latest?.revision??0,usage:{staff,products}}
}

// Check within the same BEGIN IMMEDIATE as the insert or reactivation.
export function requireCapacity(db:DatabaseSync,tenant:string,kind:"staff"|"products") {
  const {usage,limits}=planStatus(db,tenant)
  if (limits && usage[kind]>=limits[kind]) throw Error("Quota reached")
}
