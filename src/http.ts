import type {Delivery} from "./recovery.ts"
import {readFileSync} from "node:fs"
import {createServer,type RequestListener} from "node:http"
import type {DatabaseSync} from "node:sqlite"
import type {Session} from "./store.ts"
import {workspace} from "./workspace.ts"
import {api} from "./api.ts"

const vendor=new Map([
  ["/chart.js",["chart.js/dist/chart.umd.min.js","text/javascript"]],
  ["/manrope.woff2",["@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2","font/woff2"]]
])
const assets = new Map([
  ["/icon.svg","image/svg+xml"],["/manifest.webmanifest","application/manifest+json"],["/sw.js","text/javascript"],
  ["/cash.mjs","text/javascript"],["/shift.mjs","text/javascript"],
  ["/analytics.mjs","text/javascript"],
  ["/recovery.mjs","text/javascript"],
  ["/operations.mjs","text/javascript"],
  ["/export.mjs","text/javascript"],
  ["/","text/html"],["/app.mjs","text/javascript"],["/style.css","text/css"],
  ["/site.mjs","text/javascript"],["/site.css","text/css"],["/burger.svg","image/svg+xml"]
])
export function application(db:DatabaseSync,sessions?:ReadonlyMap<string,Session>,syncTenant?:string,delivery?:Delivery) {
  const handle = sessions ? api(db,sessions) : workspace(db,Date.now,syncTenant,delivery)
  return async (request:Request)=>{
    const path = new URL(request.url).pathname
    if (path==="/health" && request.method==="GET") {
      try {
        db.prepare("SELECT 1 FROM tenants LIMIT 1").get()
        return Response.json({ok:true},{headers:{"Cache-Control":"no-store"}})
      } catch {return Response.json({ok:false},{status:503})}
    }
    if (path.startsWith("/api/")) return handle(request)
    if (request.method==="GET" && ["/icon-192.png","/icon-512.png"].includes(path)) {
      return new Response(new Uint8Array(readFileSync(new URL("../web"+path,import.meta.url))),{headers:{"Content-Type":"image/png"}})
    }
    const resource=vendor.get(path)
    if (resource && request.method==="GET") {
      const data=readFileSync(new URL("../node_modules/"+resource[0],import.meta.url))
      return new Response(new Uint8Array(data),{headers:{"Content-Type":resource[1],"Cache-Control":"no-cache"}})
    }
    const type = assets.get(path)
    if (!type || request.method!=="GET") return new Response(null,{status:404})
    const file = path==="/" ? (sessions ? "/index.html" : "/site.html") : path
    let content = readFileSync(new URL("../web"+file,import.meta.url),"utf8")
    if (path==="/") {
      if (delivery) content=content.replace('id="recovery" hidden','id="recovery"')
      const till = readFileSync(new URL("../web/till.html",import.meta.url),"utf8")
      content = content.replace("<!-- till -->",till).replace(/<!-- icon:([a-z-]+) -->/g,(_,name)=>
        readFileSync(new URL("../node_modules/lucide-static/icons/"+name+".svg",import.meta.url),"utf8")
          .replace("<svg",'<svg aria-hidden="true"').trim())
    }
    return new Response(content,{headers:{
      "Content-Type":type+"; charset=utf-8","Cache-Control":"no-store",
      "Content-Security-Policy":"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      "Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"
    }})
  }
}

export function server(handle:ReturnType<typeof application>) {
  return createServer(listener(handle))
}

export function listener(handle:ReturnType<typeof application>,limit=65536):RequestListener {
  return async (req,res)=>{
    try {
      const chunks:Buffer[] = []
      let length = 0
      for await (const chunk of req) {
        length += chunk.length
        if (length>limit) {res.writeHead(413).end();return}
        chunks.push(chunk)
      }
      const request = new Request("http://localhost"+req.url,{
        method:req.method,headers:{authorization:req.headers.authorization??"",
          "content-type":req.headers["content-type"]??""},
        body:chunks.length ? Buffer.concat(chunks) : undefined
      })
      const response = await handle(request)
      res.writeHead(response.status,Object.fromEntries(response.headers))
      res.end(Buffer.from(await response.arrayBuffer()))
    } catch {
      res.writeHead(400).end()
    }
  }
}
