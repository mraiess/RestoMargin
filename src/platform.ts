import {randomBytes} from "node:crypto"
import type {DatabaseSync} from "node:sqlite"
import {derive,emailAddress} from "./accounts.ts"
import {transaction} from "./store.ts"
import {text} from "./validation.ts"

export async function bootstrap(db:DatabaseSync,address:string,password:string) {
  const email=emailAddress(address)
  if (text(password).length<12) throw Error("Invalid password")
  const salt=randomBytes(16).toString("hex")
  const digest=(await derive(password,salt)).toString("hex")
  transaction(db,()=>{
    if (db.prepare("SELECT 1 FROM platform_admin").get() ||
      db.prepare("SELECT 1 FROM accounts WHERE email=?").get(email)) throw Error("Account conflict")
    db.prepare("INSERT INTO platform_admin VALUES (1,?,?,?)").run(email,salt,digest)
  })
}

export function logPlatform(db:DatabaseSync,actor:string,action:string,tenant:string) {
  db.prepare("INSERT INTO platform_log(at,actor,action,tenant) VALUES (?,?,?,?)")
    .run(new Date().toISOString(),actor,action,tenant)
}

export function restaurants(db:DatabaseSync) {
  return db.prepare(`SELECT r.tenant,r.name,r.enabled,a.name manager,a.email,
    (SELECT json_group_array(target) FROM comparison_access WHERE home=r.tenant AND owner=a.id) comparisons,
    EXISTS(SELECT 1 FROM menu m WHERE m.tenant=r.tenant) hasMenu,
    EXISTS(SELECT 1 FROM tickets t WHERE t.tenant=r.tenant) hasSale,
    (SELECT count(*) FROM users u JOIN accounts b USING(tenant,id)
      WHERE u.tenant=r.tenant AND u.role='cashier' AND b.enabled=1) cashiers,
    e.plan,e.staff,e.products,coalesce(e.revision,0) revision
    FROM restaurants r JOIN accounts a ON a.tenant=r.tenant JOIN users u ON u.id=a.id AND u.tenant=r.tenant
    LEFT JOIN subscription_events e ON e.tenant=r.tenant AND e.revision=(
      SELECT max(revision) FROM subscription_events WHERE tenant=r.tenant)
    WHERE u.role='owner' AND NOT EXISTS(SELECT 1 FROM changes c WHERE c.tenant=r.tenant
      AND c.kind='staff' AND c.reason='create' AND c.reference=a.id)
    ORDER BY r.name COLLATE NOCASE,a.email`).all().map(({comparisons,...r})=>({...r,comparisons:JSON.parse(String(comparisons))}))
}
