import {backup,DatabaseSync} from "node:sqlite"
import {chmodSync,linkSync,mkdtempSync,rmSync} from "node:fs"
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
