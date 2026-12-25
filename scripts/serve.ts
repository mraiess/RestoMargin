import {readFileSync} from "node:fs"
import {createServer as https} from "node:https"
import {smtp} from "../src/recovery.ts"
import {startSync} from "../src/remote.ts"
import {application,listener,server} from "../src/http.ts"
import {openStore} from "../src/store.ts"

if (process.argv.includes("--owner") || process.argv.includes("--demo")) {
  await import("./start.ts")
} else {
  const {RM_SYNC_URL:url,RM_SYNC_TENANT:tenant,RM_SYNC_SECRET:secret,RM_SYNC_CA:ca,
    RM_TLS_KEY:key,RM_TLS_CERT:cert,RM_BIND:host="127.0.0.1",RM_PORT="3200"}=process.env
  const port=Number(RM_PORT)
  if (!Number.isInteger(port) || port<1 || port>65535) throw Error("Invalid RM_PORT")
  if (!!key!==!!cert) throw Error("Both TLS key and certificate paths are required")
  if ((url || tenant || secret || ca) && !(url && tenant && secret && secret.length>=32 && new URL(url).protocol==="https:")) {
    throw Error("Provide a complete HTTPS sync configuration")
  }
  const db=openStore("restaurants.sqlite")
  if (url && tenant && secret) startSync(db,{url,tenant,secret,ca:ca?readFileSync(ca):undefined})
  const handle=application(db,undefined,tenant,smtp(process.env))
  const app=key && cert ? https({key:readFileSync(key),cert:readFileSync(cert)},listener(handle)) : server(handle)
  app.listen(port,host,()=>console.log("RestoMargin • "+(key?"https":"http")+"://"+host+":"+port))
}
