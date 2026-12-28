import test from "node:test"
import assert from "node:assert/strict"
import {parseHTML} from "linkedom"
import {openStore} from "../src/store.ts"
import {application} from "./provision.ts"
import {site} from "../web/site.mjs"

export async function setupSite(t) {
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const serve=application(db)
  const send=(path,init)=>serve(new Request("http://localhost"+path,init))
  const {document}=parseHTML(await (await send("/")).text())
  const get=id=>document.getElementById(id)
  site(document,send)
  const submit=async (id,values)=>{
    for (const [key,value] of Object.entries(values)) get(key).value=value
    await get(id).onsubmit({preventDefault(){}})
  }
  return {get,submit,document,send}
}
const password="sample-password"
test("provisioned restaurant, menu, team, staff sale and owner drilldown",async t=>{
  const {get,submit,document,send}=await setupSite(t)
  for (const asset of ["site.mjs","site.css","app.mjs","operations.mjs","export.mjs","burger.svg"]) assert.equal((await send("/"+asset)).status,200)
  await send("/api/fixture",{method:"POST",body:JSON.stringify({restaurant:"Atlas",name:"Sara",email:"sara@example.test",password})})
  await submit("auth",{email:"sara@example.test",password})
  assert.equal(get("workspace").hidden,false)
  assert.equal(get("place").textContent,"Atlas")
  get("nav-settings").click()
  await submit("rename",{newName:"Atlas Centre"})
  assert.equal(get("place").textContent,"Atlas Centre")
  assert.match(get("sessions").textContent,/Cette session/)
  get("nav-catalog").click()
  get("addProduct").click()
  await submit("product",{sku:"T",productName:"Tacos",category:"Snack",price:"35",cost:"14,50",stock:"3",reason:"Ouverture"})
  assert.match(get("productRows").textContent,/Tacos/)
  get("nav-team").click()
  await submit("staff",{staffName:"Ali",staffEmail:"ali@example.test",staffPassword:password})
  assert.match(get("staffRows").textContent,/Ali/)
  await get("logout").onclick()
  await submit("auth",{email:"ali@example.test",password})
  assert.ok(get("management").hidden)
  assert.equal(get("caisse").hidden,false)
  assert.doesNotMatch(document.body.textContent,/14\.50 MAD/)
  get("products").querySelector("button").click()
  get("tender").value="50"
  get("tender").oninput()
  await get("pay").onclick()
  assert.match(get("message").textContent,/15.00 MAD/)
  await get("logout").onclick()
  await submit("auth",{email:"sara@example.test",password})
  assert.match(get("summary").textContent,/20.50 MAD/)
  get("nav-sales").click()
  assert.match(get("filtered").textContent,/20.50 MAD/)
  get("ticketQuery").value="missing"
  get("ticketQuery").oninput()
  assert.ok(get("export").disabled)
  get("ticketQuery").value="Tacos"
  get("ticketQuery").oninput()
  assert.equal(get("export").disabled,false)
  assert.match(get("salesRows").textContent,/Ali/)
  get("salesRows").querySelector("button").click()
  assert.match(get("details").textContent,/Tacos/)
  assert.match(get("details").textContent,/14.50 MAD/)
  get("nav-stockHistory").click()
  assert.match(get("movements").textContent,/Tacos/)
  get("stockQuery").value="missing"
  get("stockQuery").oninput()
  assert.match(get("movements").textContent,/Aucun/)
})

test("cashier discount, refund retry, cancellation and drawer audit",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const serve=application(db)
  let lose=true
  const send=async (path,init)=>{
    const reply=await serve(new Request("http://localhost"+path,init))
    if (path==="/api/actions" && lose) {lose=false;throw Error("timeout")}
    return reply
  }
  const post=async (path,body,token)=> (await send("/api/"+path,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(body)})).json()
  const {token}=await post("fixture",{restaurant:"Atlas",name:"Sara",email:"sara@example.test",password})
  await post("staff",{name:"Ali",email:"ali@example.test",password},token)
  await post("catalog",{sku:"T",name:"Tacos",category:"Snack",stock:1,price:3500,cost:1450,version:0,reason:"Opening"},token)
  const {document}=parseHTML(await (await send("/")).text())
  site(document,send)
  const get=id=>document.getElementById(id)
  const event={preventDefault(){}}
  get("email").value="ali@example.test"
  get("password").value=password
  await get("auth").onsubmit(event)
  get("products").querySelector("button").click()
  get("discount").value="5"
  get("tender").value="30"
  get("tender").oninput()
  assert.ok(get("pay").disabled)
  get("discountReason").value="Promo"
  get("discountReason").oninput()
  await get("pay").onclick()
  assert.match(get("message").textContent,/30.00 MAD/)
  get("refundAmount").value="10"
  get("actionReason").value="Retour"
  await get("refund").onclick()
  assert.match(get("reviewText").textContent,/30.00 MAD/)
  await get("confirmAction").onclick()
  assert.ok(get("refundAmount").disabled)
  assert.ok(get("useReceipt").disabled)
  assert.ok(get("recentReferences").querySelector("button").disabled)
  await get("refund").onclick()
  assert.equal(get("useReceipt").disabled,false)
  assert.equal(db.prepare("SELECT sum(delta) n FROM cash").get().n,2000)
  get("actionReason").value="Erreur"
  await get("cancelTicket").onclick()
  await get("confirmAction").onclick()
  get("drawerReason").value="Comptage"
  await get("drawer").onclick()
  assert.equal(db.prepare("SELECT count(*) n FROM audit").get().n,4)
  assert.equal(db.prepare("SELECT stock FROM menu").get().stock,0)
})

test("recovery UI requests and consumes a one-time link through an in-memory mailbox",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  let hash=""
  const handle=application(db,undefined,undefined,async (email,purpose,code)=>{hash="#"+purpose+"="+code})
  const send=(path,init)=>handle(new Request("http://localhost"+path,init))
  await send("/api/fixture",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    name:"Sara",restaurant:"Atlas",email:"test@example.test",password
  })})
  async function page() {
    const {document}=parseHTML(await (await send("/")).text())
    site(document,send,{hash})
    return id=>document.getElementById(id)
  }
  const form=await page()
  form("email").value="test@example.test"
  await form("forgot").onclick()
  const reset=await page()
  assert.equal(reset("linkForm").hidden,false)
  reset("newPassword").value="changed-password"
  await reset("linkForm").onsubmit({preventDefault(){}})
  assert.match(reset("linkStatus").textContent,/modifié/)
})

test("owner cash review handles a stale journal, lost reply and logout",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  const serve=application(db)
  let lose=true,token=""
  const send=async (path,init)=>{
    const res=await serve(new Request("http://localhost"+path,init))
    if (path==="/api/login") token=(await res.clone().json()).token
    if (path==="/api/cash" && lose && res.ok) {lose=false;throw Error("timeout")}
    return res
  }
  const {document}=parseHTML(await (await send("/")).text())
  site(document,send)
  const get=id=>document.getElementById(id)
  const event={preventDefault(){}}
  await send("/api/fixture",{method:"POST",body:JSON.stringify({restaurant:"Atlas",name:"Sara",email:"sara@example.test",password})})
  for (const [id,value] of Object.entries({email:"sara@example.test",password})) get(id).value=value
  await get("auth").onsubmit(event)
  await get("nav-cashReview").onclick()
  assert.match(get("cashEntries").textContent,/Aucun/)
  get("opening").value="2"
  get("counted").value="2"
  get("counted").oninput()
  await send("/api/actions",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:JSON.stringify({eventId:"opening",action:{kind:"openDrawer",reason:"Test"}})})
  await get("cashForm").onsubmit(event)
  assert.match(get("cashEntries").textContent,/Test/)
  assert.equal(get("counted").value,"")
  assert.ok(get("saveCount").disabled)
  get("counted").value="2"
  get("counted").oninput()
  await get("cashForm").onsubmit(event)
  assert.ok(get("counted").disabled)
  assert.match(get("saveCount").textContent,/Réessayer/)
  await get("cashForm").onsubmit(event)
  assert.equal(db.prepare("SELECT count(*) n FROM changes WHERE kind='cashCheck'").get().n,1)
  assert.match(get("countHistory").textContent,/Sara/)
  get("cashDate").value="2020-02-29"
  await get("cashDate").onchange()
  assert.doesNotMatch(get("countHistory").textContent,/Sara/)
  assert.equal(get("opening").value,"")
  await get("logout").onclick()
  assert.equal(get("countHistory").textContent,"")
})

test("a new payment cannot retarget a refund draft, and a chosen ticket can be reused without submitting",async t=>{
  const {get}=await setupSite(t)
  await get("previewTill").onclick({preventDefault(){}})
  async function sale() {
    get("products").querySelector("button").click()
    get("exact").click()
    await get("pay").onclick()
  }
  await sale()
  const first=get("reference").value
  assert.ok(first)
  get("adjustments").open=true
  get("refundAmount").value="1.25"
  get("actionReason").value="Retour"
  await sale()
  assert.equal(get("reference").value,first)
  assert.equal(get("refundAmount").value,"1.25")
  assert.equal(get("actionReason").value,"Retour")
  const second=get("lastReceipt").querySelector("code").textContent
  assert.notEqual(first,second)
  assert.equal(get("recentReferences").querySelectorAll("button").length,2)
  get("useReceipt").click()
  assert.equal(get("reference").value,second)
  assert.equal(get("refundAmount").value,"")
  assert.equal(get("actionReason").value,"")
  assert.equal(get("actionStatus").textContent,"")
  get("recentReferences").querySelectorAll("button")[1].click()
  assert.equal(get("reference").value,first)
  await get("logout").onclick()
  assert.ok(get("lastReceipt").hidden)
  assert.equal(get("recentReferences").textContent,"")
})

test("unlimited menu, favorites and held orders preserve options without recording a payment",async t=>{
  const {get}=await setupSite(t)
  await get("previewTill").onclick({preventDefault(){}})
  const taco=()=>get("products").querySelector('[data-sku="A01"]')
  taco().click();taco().click()
  assert.equal(get("total").textContent,"70.00 MAD")
  get("takeaway").click()
  get("orderNote").value="Bien cuit"
  get("tender").value="50";get("tender").oninput()
  assert.equal(get("change").textContent,"20.00 MAD")
  assert.equal(get("changeLabel").textContent,"Il manque")
  await get("hold").onclick()
  assert.ok(get("lastReceipt").hidden)
  assert.equal(get("total").textContent,"0.00 MAD")
  get("held").querySelector("button").click()
  assert.equal(get("takeaway").getAttribute("aria-pressed"),"true")
  assert.equal(get("orderNote").value,"Bien cuit")
  assert.equal(get("total").textContent,"70.00 MAD")
  get("exact").click()
  await get("pay").onclick()
  assert.match(get("message").textContent,/70.00 MAD/)
  assert.equal(taco().disabled,false)
  assert.equal(get("held").childElementCount,0)
})

test("owner builds a combo from the current menu and sees the markdown and gross margin",async t=>{
  const {get,submit}=await setupSite(t)
  await get("preview").onclick({preventDefault(){}})
  get("nav-catalog").click()
  get("addCombo").click()
  assert.equal(get("stockField").hidden,true)
  assert.equal(get("stockHint").hidden,true)
  for(const sku of ["A01","A02"]) get("parts").querySelector('[data-part="'+sku+'"]').value="1"
  get("price").value="45"
  get("price").oninput()
  assert.match(get("comboQuote").textContent,/26.00 MAD/)
  await submit("product",{productName:"Midi"})
  assert.match(get("productRows").textContent,/Midi/)
})
