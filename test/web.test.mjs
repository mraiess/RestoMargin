import {parseHTML} from "linkedom"
import test from "node:test"
import assert from "node:assert/strict"
import {mount} from "../web/app.mjs"
import {application} from "../src/http.ts"
import {openStore} from "../src/store.ts"
import {seed,session} from "./fixtures.ts"

test("search, edit basket, pay, retry lost response and show sold out",async t=>{
  const db = openStore(":memory:")
  t.after(()=>db.close())
  seed(db)
  const serve = application(db,new Map([["secret",session]]))
  const request = (path,init)=>serve(new Request("http://localhost"+path,init))
  const {document} = parseHTML(await (await request("/")).text())
  const find = selector=>document.querySelector(selector)
  const input = (selector,value)=>{
    find(selector).value=value
    find(selector).oninput()
  }
  let lost = true
  mount(document,async (path,init)=>{
    const result = await request(path,init)
    if (lost && path==="/api/checkout") {lost=false; throw Error("timeout")}
    return result
  })
  find("#token").value="secret"
  await find("#login").onsubmit({preventDefault(){}})
  input("#search","pizza")
  assert.equal(find("#products button"),null)
  input("#search","tac")
  find("#products button").click()
  assert.ok(find("#items button[aria-label='Ajouter Tacos']").disabled)
  assert.equal(find("#unitBadge").textContent,"1 article")
  find("#items button").click()
  assert.equal(find("#items button"),null)
  find("#products button").click()
  const productBeforeTender=find("#products button")
  input("#tender","34,99")
  assert.ok(productBeforeTender===find("#products button"))
  assert.ok(find("#pay").disabled)
  input("#tender","50")
  assert.equal(find("#change").textContent,"15.00 MAD")
  find("#jumpTicket").click()
  await find("#pay").onclick()
  assert.ok(!find("#caisse").classList.contains("ticketOpen"))
  assert.match(find("#message").textContent,/incertain/)
  assert.ok(find("#tender").disabled)
  assert.ok(find("#items button[aria-label='Retirer Tacos']").disabled)
  assert.ok(find("#items button[aria-label='Ajouter Tacos']").disabled)
  await find("#pay").onclick()
  assert.match(find("#message").textContent,/15.00 MAD/)
  assert.ok(find("#products button").disabled)
  assert.ok(find("#print").hidden)
  assert.equal(db.prepare("SELECT count(*) n FROM cash").get().n,1)
  assert.equal((await request("/src/store.ts")).status,404)
})

import {sell} from "../src/store.ts"
import {replicate} from "../src/sync.ts"
import {order} from "./fixtures.ts"

test("read-only owner screen refreshes, retains last sync on outage and clears on revocation",async t=>{
  const source = openStore(":memory:")
  const db = openStore(":memory:")
  t.after(()=>{source.close();db.close()})
  seed(source)
  seed(db)
  const sessions = new Map([["boss",{tenant:"a",user:"boss",reportOnly:true}]])
  const serve = application(db,sessions)
  const request = (path,init)=>serve(new Request("http://localhost"+path,init))
  const {document} = parseHTML(await (await request("/")).text())
  const get = id=>document.getElementById(id)
  let poll,offline=false
  mount(document,(...args)=>{
    if (offline) throw Error("offline")
    return request(...args)
  },callback=>{poll=callback})
  get("token").value="boss"
  await get("login").onsubmit({preventDefault(){}})
  assert.equal(get("dashboard").hidden,false)
  assert.equal(get("caisse").hidden,true)
  sell(source,session,order)
  replicate(source,db,"a")
  await poll()
  assert.match(get("metrics").textContent,/20.50 MAD/)
  db.exec("UPDATE sync_state SET partial=1")
  await poll()
  assert.match(get("sync").textContent,/Totaux partiels/)
  replicate(source,db,"a")
  await poll()
  assert.doesNotMatch(get("sync").textContent,/Totaux partiels/)
  const last = get("sync").textContent
  assert.match(last,/\d{4}/)
  offline=true
  await poll()
  assert.equal(get("sync").textContent,last)
  assert.match(get("message").textContent,/Hors ligne/)
  offline=false
  assert.equal((await request("/api/checkout",{method:"POST",headers:{Authorization:"Bearer boss"}})).status,403)
  sessions.clear()
  await poll()
  assert.equal(get("metrics").textContent,"")
  assert.equal(get("dashboard").hidden,true)
})

test("reload after uncertain payment reuses original ticket without caching token or totals",async t=>{
  const db = openStore(":memory:")
  t.after(()=>db.close())
  seed(db)
  const storage = new Map()
  const cache = {getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)}
  let lost = true
  const serve = application(db,new Map([["secret",session]]))
  const send = async (path,init)=>{
    const response = await serve(new Request("http://localhost"+path,init))
    if (path==="/api/checkout" && lost) {lost=false;throw Error("timeout")}
    return response
  }
  async function load() {
    const {document} = parseHTML(await (await send("/")).text())
    const get = id=>document.getElementById(id)
    mount(document,send,undefined,cache)
    get("token").value="secret"
    await get("login").onsubmit({preventDefault(){}})
    return get
  }
  const first = await load()
  first("products").querySelector("button").click()
  first("tender").value="50"
  first("tender").oninput()
  await first("pay").onclick()
  assert.equal(storage.size,1)
  assert.doesNotMatch(JSON.stringify([...storage]),/secret|total|cost|margin/i)
  const next = await load()
  assert.match(next("pay").textContent,/Réessayer/)
  await next("pay").onclick()
  assert.match(next("message").textContent,/15.00 MAD/)
  assert.equal(storage.size,0)
  assert.equal(db.prepare("SELECT count(*) n FROM cash").get().n,1)
})

test("storage failure blocks payment and menu failure preserves confirmed change",async t=>{
  const db = openStore(":memory:")
  t.after(()=>db.close())
  seed(db)
  const serve = application(db,new Map([["secret",session]]))
  const send = (path,init)=>serve(new Request("http://localhost"+path,init))
  const {document} = parseHTML(await (await send("/")).text())
  const get = id=>document.getElementById(id)
  let writable = false,requests = 0,waitingOrders
  mount(document,(path,init)=>{
    if (path==="/api/menu" && requests++>0) {
      waitingOrders=get("orderCount").textContent
      throw Error("offline")
    }
    return send(path,init)
  },undefined,{getItem(){},removeItem(){},setItem(){if (!writable) throw Error("full")}})
  get("token").value="secret"
  await get("login").onsubmit({preventDefault(){}})
  get("products").querySelector("button").click()
  await get("hold").onclick()
  assert.equal(get("orderCount").textContent,"1")
  get("held").querySelector("button").click()
  get("tender").value="50"
  get("tender").oninput()
  await get("pay").onclick()
  assert.equal(get("orderCount").textContent,"1")
  assert.equal(db.prepare("SELECT count(*) n FROM tickets").get().n,0)
  writable = true
  await get("pay").onclick()
  assert.equal(db.prepare("SELECT count(*) n FROM tickets").get().n,1)
  assert.equal(waitingOrders,"0")
  assert.match(get("message").textContent,/15.00 MAD.*Rechargez/)
  assert.ok(get("pay").disabled)
})

test("optional kitchen slip retries never post another checkout",async t=>{
  const db = openStore(":memory:")
  t.after(()=>db.close())
  seed(db)
  const serve = application(db,new Map([["secret",session]]))
  const send = (path,init)=>serve(new Request("http://localhost"+path,init))
  const {document} = parseHTML(await (await send("/")).text())
  const get = id=>document.getElementById(id)
  const attempts = []
  mount(document,send,undefined,undefined,()=>{
    attempts.push(get("slip").textContent)
    if (attempts.length===1) throw Error("dialog unavailable")
  })
  get("token").value="secret"
  await get("login").onsubmit({preventDefault(){}})
  assert.ok(get("print").hidden)
  get("products").querySelector("button").click()
  get("tender").value="50"
  get("tender").oninput()
  await get("pay").onclick()
  assert.equal(attempts.length,0)
  assert.equal(get("print").hidden,false)
  get("print").click()
  assert.match(get("printStatus").textContent,/indisponible/)
  assert.match(get("message").textContent,/15.00 MAD/)
  get("print").click()
  assert.match(attempts[0],/1 × Tacos/)
  assert.doesNotMatch(attempts[0],/MAD|COPIE/)
  assert.match(attempts[1],/COPIE/)
  assert.equal(db.prepare("SELECT count(*) n FROM cash").get().n,1)
  assert.equal(db.prepare("SELECT stock FROM menu WHERE tenant='a'").get().stock,0)
})

test("compact printed IDs work in corrections while older references stay exact",async()=>{
  const {canonicalReference}=await import("../web/app.mjs")
  const id="RM-2345-67AZ-HJKM-NPQR"
  for (const typed of [id,id.toLowerCase(),id.replaceAll("-",""),id.replaceAll("-"," ")]) {
    assert.equal(canonicalReference(typed),id)
  }
  for (const prior of ["AT-1040","pilot","59e2101d-4ee8-4c07-9dbe-4588b03b4a78","old-B73a","RM-X0II-1111-AAAA-AAAA"]) {
    assert.equal(canonicalReference(prior),prior)
  }
})
