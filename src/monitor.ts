import type {DatabaseSync} from "node:sqlite"
import {createHash} from "node:crypto"
import {readdirSync,readFileSync} from "node:fs"
import {backupStatus} from "./backup.ts"
import {checkpoint,pending} from "./sync.ts"

// Identify the served code independently of Git metadata in deployment archives.
function fingerprint(){
  const digest=createHash("sha256")
  for(const dir of ["src","web"]){
    const base=new URL("../"+dir+"/",import.meta.url)
    for(const name of readdirSync(base,{recursive:true,encoding:"utf8"}).sort()){
      if(/^[a-zA-Z0-9/_-]+\.(ts|sql|html|js|mjs|css|webmanifest|svg|png)$/.test(name)){
        digest.update(dir+"/"+name+"\0").update(readFileSync(new URL(name,base)))
      }
    }
  }
  return digest.update(readFileSync(new URL("../package-lock.json",import.meta.url))).digest("hex").slice(0,12)
}
const build=fingerprint()

export function monitor(db:DatabaseSync,now:number,tenant:string|undefined,sessions:Iterable<{tenant:string}>){
  const counts=new Map<string,number>()
  for(const s of sessions) counts.set(s.tenant,(counts.get(s.tenant)??0)+1)
  const activity=db.prepare(`SELECT r.tenant,max(t.at) lastSale FROM restaurants r
    LEFT JOIN tickets t ON r.tenant=t.tenant GROUP BY r.tenant ORDER BY r.tenant`).all()
    .map(row=>({...row,sessions:counts.get(String(row.tenant))??0}))
  const verified=backupStatus(db)
  const backup=verified && verified.attempt<=now?
    {...verified,stale:verified.verified!==null && now-verified.verified>=86400000}:null
  const saved=tenant?checkpoint(db,tenant):null
  const at=saved?.at||null
  const sync=tenant?{tenant,pending:!!saved?.partial || pending(db,tenant),at,
    stale:!!at && !(now-Date.parse(at)>=0 && now-Date.parse(at)<60000)}:null
  return {build,schema:db.prepare("PRAGMA user_version").get()?.user_version,
    runtime:process.version,uptime:Math.floor(process.uptime()),now,backup,sync,activity}
}
