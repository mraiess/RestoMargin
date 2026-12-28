import {kitchenBusy,estimate,bill,type Mirror} from "./counter.ts"
import {settings} from "./preferences.ts"
import {casablanca} from "./calendar.ts"
import {randomBytes} from "node:crypto"
import type {DatabaseSync} from "node:sqlite"
import {fields,cents,reply} from "./validation.ts"
import {auditChange,operator,transaction,type Session} from "./store.ts"

export function sendToKitchen(db:DatabaseSync,tenant:string,ticket:string,number:number){
  const now=Date.now(),forecast=estimate(db,tenant,now)
  db.prepare("INSERT INTO kitchen(tenant,ticket,number,tracking,expires,forecast) VALUES (?,?,?,?,?,?)")
    .run(tenant,ticket,number,randomBytes(24).toString("hex"),now+86400000,forecast?JSON.stringify(forecast):null)
}

function dishes(snapshot:unknown){
  const {receipt,prepItems}=JSON.parse(String(snapshot))
  return {items:prepItems??receipt.items.map((line:{name:string,sku:string,quantity:number})=>({
    name:line.name,quantity:line.quantity,extra:!!receipt.preparation?.extras.includes(line.sku)
  })),note:receipt.preparation?.note??"",without:receipt.preparation?.without??"",out:receipt.preparation?.channel==="takeaway"}
}

function change(db:DatabaseSync,session:Session,input:unknown){
  const {tenant}=session
  const {number,version,action,index}=fields(input,["number","version","action","index"])
  return transaction(db,()=>{
    const row=db.prepare(`SELECT k.*,t.snapshot FROM kitchen k JOIN tickets t ON k.tenant=t.tenant AND k.ticket=t.id
      WHERE k.tenant=? AND k.number=? AND k.version=?`).get(tenant,cents(number),cents(version))
    if(!row || row.stage===4) throw Error("Order conflict")
    let stage=Number(row.stage)
    // A financial correction after pickup must never requeue the ticket.
    if(stage===3 && db.prepare(`SELECT 1 FROM audit WHERE tenant=? AND ticket=?
      AND json_extract(event,'$.kind')='cancel'`).get(tenant,row.ticket)) throw Error("Order conflict")
    const done=new Set<number>(JSON.parse(String(row.done)))
    const times=[null,row.started,row.ready,row.collected]
    if(action==="item" && stage<2){
      const i=cents(index)
      if(!dishes(row.snapshot).items[i]) throw Error("Invalid item")
      if(!done.delete(i)) done.add(i)
    }else if(action==="advance" && stage<3) times[++stage]=new Date().toISOString()
    else if(action==="undo" && stage>0) times[stage--]=null
    else throw Error("Invalid transition")
    db.prepare(`UPDATE kitchen SET stage=?,started=?,ready=?,collected=?,done=?,version=version+1
      WHERE tenant=? AND number=?`).run(stage,times[1],times[2],times[3],JSON.stringify([...done]),tenant,cents(number))
    auditChange(db,session,"kitchen",String(row.ticket),String(action),{number,version,stage,done:[...done]})
    return {version:cents(version)+1}
  })
}

type Screen={parent:string,scope:"pickup"|"kitchen"|"counter"}
export function displays(main:DatabaseSync,previews:Map<string,DatabaseSync>,sessions:ReadonlyMap<string,Session>,now:()=>number){
  const screens=new Map<string,Screen>()
  const bills=new Map<string,Mirror>()
  const codes=new Map<string,Screen & {expires:number}>()
  function issue(parent:string,scope:Screen["scope"]){
    const active=[...screens].filter(([,s])=>s.parent===parent && s.scope===scope)
    if(active.length>=8) screens.delete(active[0][0])
    const id=randomBytes(32).toString("hex")
    screens.set(id,{parent,scope})
    return reply({token:id})
  }
  return async(path:string,token:string,request:Request)=>{
    for(const [key,state] of bills){
      if(!sessions.has(key)) bills.delete(key)
      else if(state.expires<=now()) {state.bill=null;state.confirmed=false}
    }
    for(const [key,screen] of screens) if(!sessions.has(screen.parent)) screens.delete(key)
    for(const [key,code] of codes) if(!sessions.has(code.parent) || code.expires<=now()) codes.delete(key)
    const post=request.method==="POST"
    if(path==="/api/track"){
      if(!post && /^[a-f0-9]{48}$/.test(token)){
        for(const db of [main,...previews.values()]){
          const row=db.prepare(`SELECT k.tenant,k.ticket,r.name,k.number,k.stage FROM kitchen k JOIN restaurants r USING(tenant)
            WHERE k.tracking=? AND k.expires>? AND r.enabled=1`).get(token,now())
          if(row){
            const {tenant,ticket,...data}=row
            return reply({...data,wait:Number(row.stage)<2?estimate(db,String(tenant),now(),String(ticket)):undefined,brand:settings(db,String(tenant)).brand})
          }
        }
      }
      return reply({},404)
    }
    if(path==="/api/claim" && post){
      const {scope}=fields(await request.json(),["scope"])
      const code=codes.get(token)
      if(!code || code.scope!==scope || code.expires<=now() || !sessions.has(code.parent)) return reply({},401)
      codes.delete(token)
      return issue(code.parent,code.scope)
    }
    const screen=screens.get(token)
    const parent=screen?.parent??token
    const session=sessions.get(parent)
    if(!session || !session.tenant || session.reportOnly) return reply({},401)
    const db=previews.get(parent)??main
    const input=post?await request.json():null
    if(session!==sessions.get(parent) || !db.prepare("SELECT enabled FROM restaurants WHERE tenant=?").get(session.tenant)?.enabled) return reply({},401)
    const {role}=operator(db,session)
    if(path==="/api/mirror" && post){
      if(screen || role!=="cashier") return reply({},403)
      const data=fields(input,["revision","basket"]),revision=cents(data.revision)
      const old=bills.get(parent)
      if(old && revision<old.revision) return reply({},409)
      let dataBill
      try {dataBill=bill(db,session,data.basket)}
      catch(error){
        bills.set(parent,{revision,bill:null,confirmed:false,expires:now()})
        throw error
      }
      if(old?.bill && revision===old.revision && JSON.stringify(old.bill)!==JSON.stringify(dataBill)) return reply({},409)
      const confirmed=!!old?.confirmed && old.revision===revision
      bills.set(parent,{revision,bill:dataBill,confirmed,expires:now()+12000})
      return reply({confirmed})
    }
    if((path==="/api/screens" || path==="/api/pair") && post){
      const {scope}=fields(input,["scope"])
      if(scope==="counter" && role!=="cashier") return reply({},403)
      if(scope!=="kitchen" && scope!=="pickup" && scope!=="counter") return reply({},400)
      if(screen && (screen.scope!=="kitchen" || scope!=="pickup")) return reply({},403)
      if(path==="/api/pair"){
        if(screen) return reply({},403)
        for(const [key,code] of codes) if(code.parent===parent) codes.delete(key)
        const code=randomBytes(24).toString("hex")
        codes.set(code,{parent,scope,expires:now()+90000})
        return reply({code})
      }
      return issue(parent,scope)
    }
    if(path!=="/api/board" || !screen) return reply({},403)
    if(screen.scope==="counter"){
      const live=bills.get(parent)
      if(post){
        if(!live?.bill || "paid" in live.bill || (input as {action?:string})?.action!=="confirm") return reply({},403)
        const {revision}=fields(input,["revision","action"])
        if(live.revision!==revision) return reply({},409)
        live.confirmed=true
        return reply({ok:true})
      }
      const {tenant}=session
      const name=db.prepare("SELECT name FROM restaurants WHERE tenant=?").get(tenant)!.name
      return reply({name,brand:settings(db,tenant).brand,bill:live?.bill??null,revision:live?.revision,confirmed:!!live?.confirmed,
        now:now(),wait:live?.bill?estimate(db,tenant,now()):undefined})
    }
    if(post && screen.scope==="kitchen" && (input as {action?:string})?.action==="load"){
      const {busy}=fields(input,["action","busy"])
      if(typeof busy!=="boolean") return reply({},400)
      auditChange(db,session,"load","kitchen",busy?"busy":"clear",{until:busy?now()+900000:0})
      return reply({ok:true})
    }
    if(post) return screen.scope==="kitchen"?reply(change(db,session,input)):reply({},403)
    const {tenant}=session
    const name=db.prepare("SELECT name FROM restaurants WHERE tenant=?").get(tenant)!.name
    const orders=screen.scope==="pickup"?
      db.prepare("SELECT number,stage FROM kitchen WHERE tenant=? AND stage<3 ORDER BY ready DESC,number").all(tenant):
      db.prepare(`SELECT k.number,k.version,k.stage,k.done,k.ready,t.at,t.snapshot
        FROM kitchen k JOIN tickets t ON t.tenant=k.tenant AND t.id=k.ticket
        WHERE k.tenant=? AND k.stage<3 ORDER BY t.at,k.number`).all(tenant)
      .map(({snapshot,done,...r})=>({...r,...dishes(snapshot),done:JSON.parse(String(done))}))
    const at=now()
    return reply({name,brand:settings(db,tenant).brand,orders,busy:screen.scope==="kitchen"?kitchenBusy(db,tenant,at):undefined,now:at,local:casablanca(new Date(at).toISOString())})
  }
}
