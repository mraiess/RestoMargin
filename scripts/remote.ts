import {readFileSync} from "node:fs"
import {receiver} from "../src/remote.ts"
import {openStore} from "../src/store.ts"

const env=process.env
if (!env.RM_TLS_CERT || !env.RM_TLS_KEY) throw Error("Set RM_TLS_CERT and RM_TLS_KEY paths")
const tls={cert:readFileSync(env.RM_TLS_CERT),key:readFileSync(env.RM_TLS_KEY)}
const settings={tenant:env.RM_SYNC_TENANT??"",ownerKey:env.RM_OWNER_KEY??"",secret:env.RM_SYNC_SECRET??""}
receiver(openStore("reporting.sqlite"),settings,tls).listen(3443,env.RM_BIND??"127.0.0.1",()=>{
  console.log("Read-only owner reporting on HTTPS port 3443")
})
