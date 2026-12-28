import {backup,DatabaseSync} from "node:sqlite"
import {existsSync,readFileSync,statSync,writeFileSync,renameSync,chmodSync,linkSync,mkdtempSync,rmSync} from "node:fs"
import {dirname,join} from "node:path"

// Keep incomplete files private. Publish only a validated copy to a new destination.
export async function snapshot(source:string,destination:string) {
  const input=new DatabaseSync(source,{readOnly:true})
  try {
    const folder=mkdtempSync(join(dirname(destination),".rm-snapshot-"))
    try {
      const file=join(folder,"snapshot.sqlite")
      await backup(input,file)
      chmodSync(file,0o600)
      const check=new DatabaseSync(file,{readOnly:true})
      try {
        if (check.prepare("PRAGMA integrity_check").get()?.integrity_check!=="ok" ||
          check.prepare("PRAGMA foreign_key_check").get()) throw Error("Damaged snapshot")
        for (const table of ["tenants","users","tickets","menu","cash","audit","accounts","stream"]) {
          check.prepare("SELECT 1 FROM "+table+" LIMIT 1").get()
        }
      } finally {check.close()}
      linkSync(file,destination)
    } finally {rmSync(folder,{recursive:true})}
  } finally {input.close()}
}

// Keep operational evidence outside the source database. A restored copy must
// earn its own status, even if it retains the original replication identifier.
type Evidence={attempt:number,verified:number|null,failed:boolean}
function identity(db:DatabaseSync) {
  const path=db.location()
  if(!path) return
  const {dev,ino}=statSync(path,{bigint:true})
  const id=db.prepare("SELECT id FROM origin").get()?.id
  if(id) return {file:path+".health.json",key:[dev,ino,id].join("/")}
}
export function backupStatus(db:DatabaseSync):Evidence|null{
  try{
    const ref=identity(db)
    if(!ref || statSync(ref.file).size>2048) return null
    const {key,attempt,verified,failed}=JSON.parse(readFileSync(ref.file,"utf8"))
    if(key!==ref.key || !Number.isSafeInteger(attempt) || attempt<=0 || attempt>8640000000000000 ||
      typeof failed!=="boolean" || (!failed && verified!==attempt) ||
      (verified!==null && (!Number.isSafeInteger(verified) || verified<=0 || verified>attempt))) return null
    return {attempt,verified,failed}
  }catch{return null}
}
function logAttempt(source:string,failed:boolean){
  const db=new DatabaseSync(source,{readOnly:true})
  try{
    const ref=identity(db)
    if(!ref) return
    // A colliding unrelated file (including a backup destination) must survive.
    const previous=backupStatus(db)
    if(!previous && existsSync(ref.file)){
      if(statSync(ref.file).size>2048 || JSON.parse(readFileSync(ref.file,"utf8")).format!=="rm-backup-1") throw Error("Status file occupied")
    }
    const attempt=Date.now()
    const verified=failed?previous?.verified??null:attempt
    const folder=mkdtempSync(join(dirname(ref.file),".rm-status-"))
    try{
      const file=join(folder,"evidence")
      writeFileSync(file,JSON.stringify({format:"rm-backup-1",key:ref.key,attempt,verified,failed}),{mode:0o600})
      renameSync(file,ref.file)
    }finally{rmSync(folder,{recursive:true})}
  }finally{db.close()}
}
export async function snapshotWithStatus(source:string,destination:string){
  let failed=true
  try{
    await snapshot(source,destination)
    failed=false
  } finally {
    try{logAttempt(source,failed)}
    catch{console.warn("Could not record backup status beside the source database.")}
  }
}
