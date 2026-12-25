import test from "node:test"
import assert from "node:assert/strict"
import {Duplex} from "node:stream"
import {once} from "node:events"
import {application,server} from "../src/http.ts"
import {openStore} from "../src/store.ts"
import {seed,order,session} from "./fixtures.ts"

test("HTTP parser, asset allowlist, auth, sale, retry and payload limit",{timeout:3000},async t=>{
  const db = openStore(":memory:")
  t.after(()=>db.close())
  seed(db)
  const app = server(application(db,new Map([["key",session]])))
  async function send(path:string,body="",key="key") {
    let response = ""
    const stream = new Duplex({
      read(){},
      write(chunk,encoding,done){response+=chunk.toString();done()}
    })
    const finished = once(stream,"finish")
    app.emit("connection",stream)
    stream.push([
      (body?"POST ":"GET ")+path+" HTTP/1.1",
      "Host: localhost","Connection: close","Authorization: Bearer "+key,
      "Content-Type: application/json","Content-Length: "+Buffer.byteLength(body),"",body
    ].join("\r\n"))
    await finished
    return response
  }
  assert.match(await send("/"),/RestoMargin/)
  assert.match(await send("/app.mjs"),/text\/javascript/)
  assert.match(await send("/demo.sqlite"),/^HTTP\/1.1 404/)
  assert.match(await send("/api/menu","","bad"),/^HTTP\/1.1 401/)
  assert.match(await send("/api/checkout","x".repeat(65537)),/^HTTP\/1.1 413/)
  for (let i=0;i<2;i++) {
    const result = await send("/api/checkout",JSON.stringify(order))
    assert.match(result,/^HTTP\/1.1 200/)
    assert.match(result,/"change":1500/)
    assert.doesNotMatch(result,/cost|margin/i)
  }
  assert.equal(db.prepare("SELECT count(*) n FROM tickets").get()?.n,1)
})
