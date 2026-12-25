import {mkdirSync,readdirSync} from "node:fs"
import {execFileSync} from "node:child_process"

// Node 24 runs these files directly. Include only deployable sources and locked dependencies.
const files=["package.json","package-lock.json","README.md","docs/operations.md","docs/pilot.html",
  "scripts/serve.ts","scripts/plans.ts","scripts/superadmin.ts","scripts/remote.ts","scripts/start.ts","scripts/snapshot.ts","scripts/demo.ts"]
for (const root of ["web","src"]) {
  for (const name of readdirSync(root,{recursive:true})) {
    if (/^[a-zA-Z0-9/_-]+\.(ts|sql|html|js|mjs|css|webmanifest|svg|png)$/.test(name)) files.push(root+"/"+name)
  }
}
mkdirSync("dist",{recursive:true})
execFileSync("tar",["-czf","dist/restomargin.tar.gz",...files.sort()])
console.log("Created dist/restomargin.tar.gz")
