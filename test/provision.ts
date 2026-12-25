// Synthetic fixture adapter for legacy domain scenarios. Never shipped with the HTTP server.
import {application as app} from "../src/http.ts"
import {workspace as service} from "../src/workspace.ts"
import {createAccount} from "../src/accounts.ts"
import type {DatabaseSync} from "node:sqlite"
function fixtures(db:DatabaseSync,handle:ReturnType<typeof service>) {
  return async (req:Request)=>{
    if (new URL(req.url).pathname!=="/api/fixture") return handle(req)
    const data=await req.json()
    try {await createAccount(db,data)}
    catch(error) {return Response.json({},{status:(error as Error).message.endsWith("conflict")?409:400})}
    return handle(new Request("http://localhost/api/login",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({email:data.email,password:data.password})}))
  }
}
export const workspace=(...args:Parameters<typeof service>)=>fixtures(args[0],service(...args))
export const application=(...args:Parameters<typeof app>)=>fixtures(args[0],app(...args))
