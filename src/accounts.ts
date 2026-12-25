import {logPlatform} from "./platform.ts"
import {requireCapacity} from "./plans.ts"
import {randomBytes,randomUUID,scrypt,timingSafeEqual} from "node:crypto"
import type {DatabaseSync} from "node:sqlite"
import {transaction,operator,auditChange,type Session} from "./store.ts"
import {fields,text} from "./validation.ts"

export function derive(password:string,salt:string) {
  return new Promise<Buffer>((resolve,reject)=>{
    scrypt(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024},(error,key)=>{
      if (error) reject(error)
      else resolve(key)
    })
  })
}

export function emailAddress(input:unknown) {
  const value = text(input).trim().toLowerCase()
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(value)) throw Error("Invalid email")
  return value
}

export async function createAccount(db:DatabaseSync,input:unknown,parent?:Session,creator?:string) {
  const data = fields(input,parent?["name","email","password","role"]:["name","email","password","restaurant"])
  const {role="cashier"}=parent?data:{role:"owner"}
  if (role!=="owner" && role!=="cashier") throw Error("Invalid role")
  const email = emailAddress(data.email)
  const name = text(data.name).trim()
  const password = text(data.password)
  if (password.length<12) throw Error("Invalid password")
  const restaurant = parent?null:text(data.restaurant).trim()
  const salt = randomBytes(16).toString("hex")
  const digest = (await derive(password,salt)).toString("hex")
  const tenant = parent?.tenant??randomUUID()
  const user = randomUUID()
  return transaction(db,()=>{
    if (parent && operator(db,parent).role!=="owner") throw Error("Forbidden")
    if (db.prepare("SELECT 1 FROM accounts WHERE email=? UNION ALL SELECT 1 FROM platform_admin WHERE email=?").get(email,email)) throw Error("Account conflict")
    if (parent) requireCapacity(db,tenant,"staff")
    if (restaurant) {
      db.prepare("INSERT INTO tenants VALUES (?)").run(tenant)
      db.prepare("INSERT INTO restaurants(tenant,name) VALUES (?,?)").run(tenant,restaurant)
    }
    db.prepare("INSERT INTO users VALUES (?,?,?)").run(tenant,user,role)
    db.prepare("INSERT INTO accounts(email,tenant,id,name,salt,digest) VALUES (?,?,?,?,?,?)")
      .run(email,tenant,user,name,salt,digest)
    if (creator) logPlatform(db,creator,"create",tenant)
    if (parent) auditChange(db,parent,"staff",user,"create",{enabled:true,role})
    return {tenant,user}
  })
}

export async function authenticate(db:DatabaseSync,email:string,password:unknown):Promise<Session|undefined> {
  const root=db.prepare("SELECT salt,digest FROM platform_admin WHERE email=?").get(email)
  const row = root??db.prepare("SELECT a.* FROM accounts a JOIN restaurants r USING(tenant) WHERE a.email=? AND a.enabled=1 AND r.enabled=1").get(email)
  const key = await derive(text(password),String(row?.salt??"missing"))
  if (!row || !timingSafeEqual(key,Buffer.from(String(row.digest),"hex"))) return
  if (root) return {tenant:"",user:email}
  return {tenant:String(row.tenant),user:String(row.id)}
}
