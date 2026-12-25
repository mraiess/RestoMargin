import type {DatabaseSync} from "node:sqlite"
import {createHash,randomBytes} from "node:crypto"
import {createTransport} from "nodemailer"
import {derive,emailAddress} from "./accounts.ts"
import {auditChange,transaction,type Session} from "./store.ts"
import {fields,reply,text} from "./validation.ts"

type Message={from:string,to:string,subject:string,text:string}
type Purpose="verify"|"reset"
export type Delivery=(email:string,purpose:Purpose,code:string)=>Promise<void>
export function mailDelivery(origin:string,from:string,send:(message:Message)=>Promise<unknown>):Delivery {
  const base=new URL(origin)
  if (base.protocol!=="https:" || base.username || base.password) throw Error("HTTPS website URL required")
  return async (email,purpose,code)=>{
    const subject=purpose==="verify"?"Vérifiez votre adresse":"Réinitialisez votre mot de passe"
    const url=base.origin+"/#"+purpose+"="+code
    await send({from,to:email,subject:"RestoMargin · "+subject,
      text:subject+"\n"+url+"\nCe lien est valable 15 minutes. Ignorez ce message si vous n’avez rien demandé."})
  }
}

export function smtp(env:NodeJS.ProcessEnv) {
  if (!env.RM_SMTP_URL) return
  if (!env.RM_SITE_URL || !env.RM_MAIL_FROM || new URL(env.RM_SMTP_URL).protocol!=="smtps:") {
    throw Error("Provide an SMTPS URL, site URL and sender")
  }
  const transport=createTransport(env.RM_SMTP_URL)
  return mailDelivery(env.RM_SITE_URL,env.RM_MAIL_FROM,message=>transport.sendMail(message))
}

const hash=(code:string)=>createHash("sha256").update(code).digest("hex")

export function recovery(db:DatabaseSync,deliver:Delivery,now:()=>number,revoke:(account:Session)=>void) {
  const limits=new Map<string,number>()
  return async (input:unknown,consume:boolean)=>{
    if (!consume) {
      const data=fields(input,["email","purpose"])
      const email=emailAddress(data.email)
      const purpose=data.purpose
      if (purpose!=="verify" && purpose!=="reset") return reply({},400)
      for (const [key,expiry] of limits) if (expiry<=now()) limits.delete(key)
      const key=purpose+":"+email
      if (limits.has(key) || limits.size>=100) return reply({},429)
      limits.set(key,now()+60000)
      const row=db.prepare("SELECT verified FROM accounts WHERE email=? AND enabled=1").get(email)
      if (row && (purpose==="reset" || !row.verified)) {
        const code=randomBytes(32).toString("hex")
        db.prepare("INSERT OR REPLACE INTO account_links VALUES (?,?,?,?)")
          .run(email,purpose,hash(code),now()+900000)
        void deliver(email,purpose,code).catch(()=>console.warn("Account mail delivery failed"))
      }
      return reply({},202)
    }
    const data=fields(input,["code","password"])
    const digest=hash(text(data.code))
    const row=db.prepare(`SELECT tenant,id,purpose,email FROM account_links JOIN accounts USING(email)
      WHERE account_links.digest=? AND expires>? AND enabled=1`).get(digest,now())
    if (!row) return reply({},400)
    const account={tenant:String(row.tenant),user:String(row.id)}
    const reset=row.purpose==="reset"
    if (reset && text(data.password).length<12) return reply({},400)
    const salt=randomBytes(16).toString("hex")
    const key=reset?await derive(text(data.password),salt):undefined
    transaction(db,()=>{
      const deleted=db.prepare("DELETE FROM account_links WHERE digest=? AND expires>?").run(digest,now())
      if (!deleted.changes) throw Error("Invalid link")
      if (key) {
        db.prepare("UPDATE accounts SET salt=?,digest=?,verified=1 WHERE email=?").run(salt,key.toString("hex"),row.email)
        db.prepare("DELETE FROM account_links WHERE email=?").run(row.email)
      } else db.prepare("UPDATE accounts SET verified=1 WHERE email=?").run(row.email)
      auditChange(db,account,"account",account.user,String(row.purpose),{})
    })
    if (reset) revoke(account)
    return reply({ok:true})
  }
}
