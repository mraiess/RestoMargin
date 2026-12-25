import {requireCapacity} from "./plans.ts"
import type {DatabaseSync} from "node:sqlite"
import {auditChange,operator,transaction,type Session} from "./store.ts"
import {fields,cents,text} from "./validation.ts"

const products = "SELECT sku,name,price,cost,stock,category,version FROM menu JOIN product_meta USING(tenant,sku) WHERE tenant=?"

export function catalog(db:DatabaseSync,session:Session) {
  if (operator(db,session).role!=="owner") throw Error("Forbidden")
  return db.prepare(products+" ORDER BY category,name").all(session.tenant)
}

export function saveProduct(db:DatabaseSync,session:Session,input:unknown) {
  const data = fields(input,["sku","name","category","price","cost","stock","version","reason"])
  const sku = text(data.sku).trim()
  const name = text(data.name).trim()
  const category = text(data.category).trim()
  const reason = text(data.reason).trim()
  const price = cents(data.price),cost = cents(data.cost),stock = cents(data.stock)
  const version = cents(data.version)
  const {tenant} = session
  return transaction(db,()=>{
    if (operator(db,session).role!=="owner") throw Error("Forbidden")
    const lookup = db.prepare(products+" AND sku=?")
    const before = lookup.get(tenant,sku)
    if ((before?.version??0)!==version) throw Error("Product conflict")
    if (before) {
      db.prepare("UPDATE menu SET name=?,price=?,cost=?,stock=? WHERE tenant=? AND sku=?")
        .run(name,price,cost,stock,tenant,sku)
    } else {
      requireCapacity(db,tenant,"products")
      db.prepare("INSERT INTO menu VALUES (?,?,?,?,?,?)").run(tenant,sku,name,price,cost,stock)
    }
    db.prepare("UPDATE product_meta SET category=? WHERE tenant=? AND sku=?").run(category,tenant,sku)
    const after = lookup.get(tenant,sku)
    auditChange(db,session,"product",sku,reason,{before:before??null,after})
    if (!before || before.stock!==stock) {
      auditChange(db,session,"stock",sku,reason,{delta:stock-Number(before?.stock??0),balance:stock,name})
    }
    return after
  })
}

export function stockHistory(db:DatabaseSync,session:Session) {
  if (operator(db,session).role!=="owner") throw Error("Forbidden")
  return db.prepare(`SELECT c.reference sku,c.at,c.reason,c.details,coalesce(a.name,c.operator) operator FROM changes c
    LEFT JOIN accounts a ON c.tenant=a.tenant AND c.operator=a.id
    WHERE c.tenant=? AND c.kind='stock' ORDER BY c.seq DESC`).all(session.tenant)
    .map(({details,...entry})=>({...entry,...JSON.parse(String(details))}))
}
