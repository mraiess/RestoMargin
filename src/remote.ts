import {createServer,request,type ServerOptions} from "node:https"
import type {DatabaseSync} from "node:sqlite"
import {application,listener} from "./http.ts"
import {acknowledge,applyBatch,checkpoint,collect,maxBatchBytes} from "./sync.ts"
import {reply} from "./validation.ts"

type Target = {url:string,tenant:string,secret:string,ca?:Buffer}
type Receiver = {tenant:string,secret:string,ownerKey:string}

export function receiver(db:DatabaseSync,config:Receiver,tls:ServerOptions) {
  const {tenant,secret,ownerKey}=config
  if (!tenant || !secret || !ownerKey || secret===ownerKey || Math.min(secret.length,ownerKey.length)<32) {
    throw Error("Configure one tenant and two different long random keys")
  }
  const user="remote-viewer"
  db.prepare("INSERT OR IGNORE INTO tenants VALUES (?)").run(tenant)
  db.prepare("INSERT OR IGNORE INTO users VALUES (?,?,'owner')").run(tenant,user)
  const ui=application(db,new Map([[ownerKey,{tenant,user,reportOnly:true}]]))
  return createServer(tls,listener(async req=>{
    const path=new URL(req.url).pathname
    if (path!=="/sync") {
      if (req.method!=="GET") return reply({},405)
      const result=await ui(req)
      if (path!=="/") return result
      return new Response((await result.text()).replace("Démo locale","Suivi distant").replace("RestoMargin · Caisse","RestoMargin · Suivi distant")
        .replace("Ouvrir une session","Suivi du restaurant")
        .replace("Clé affichée dans le terminal","Clé propriétaire"),{headers:result.headers})
    }
    if (req.headers.get("authorization")!=="Bearer "+secret) return reply({},401)
    if (req.method==="GET") return reply({tenant,state:checkpoint(db,tenant)})
    if (req.method!=="POST") return reply({},405)
    try {
      return reply(applyBatch(db,tenant,await req.json()))
    } catch {return reply({},409)}
  },maxBatchBytes))
}

export function remoteRequest(target:Target,path:string,body?:unknown):Promise<Record<string,any>> {
  return new Promise((resolve,reject)=>{
    const url=new URL(path,target.url)
    if (url.protocol!=="https:" || target.secret.length<32) throw Error("HTTPS and a sync key required")
    const req=request(url,{method:body?"POST":"GET",ca:target.ca,agent:false,
      headers:{Authorization:"Bearer "+target.secret,"Content-Type":"application/json"},
      signal:AbortSignal.timeout(10000)},res=>{
      let raw=""
      res.setEncoding("utf8")
      res.on("error",reject)
      res.on("data",chunk=>{raw+=chunk})
      res.on("end",()=>{
        if (res.statusCode!==200) return reject(Error("Remote sync rejected"))
        try {resolve(JSON.parse(raw))} catch {reject(Error("Invalid reply"))}
      })
    })
    req.on("error",reject)
    req.end(body?JSON.stringify(body):undefined)
  })
}

export async function push(db:DatabaseSync,target:Target) {
  const {tenant}=target
  if (!db.prepare("SELECT 1 FROM tenants WHERE id=?").get(tenant)) throw Error("Unknown source")
  const remote=await remoteRequest(target,"/sync")
  if (tenant!==remote.tenant) throw Error("Restaurant mismatch")
  let saved=remote.state
  do {
    const batch=collect(db,tenant,saved)
    const receipt=await remoteRequest(target,"/sync",batch)
    const {origin,cursor,at,partial}=batch.state
    if (receipt.origin!==origin || receipt.cursor!==cursor || receipt.at!==at || receipt.partial!==partial) {
      throw Error("Acknowledgement mismatch")
    }
    saved=batch.state
    acknowledge(db,tenant,saved)
  } while (saved.partial)
}

export function startSync(db:DatabaseSync,target:Target,interval=5000) {
  let stopped=false,failed=false
  async function tick() {
    if (stopped) return
    try {
      await push(db,target)
      failed=false
    } catch {
      if (!failed) console.warn("Remote reporting unavailable. Retrying automatically.")
      failed=true
    }
    if (!stopped) setTimeout(tick,interval).unref()
  }
  void tick()
  return ()=>{stopped=true}
}
