import {setTimeout as delay} from "node:timers/promises"
import {openStore} from "../src/store.ts"
import {workspace} from "./provision.ts"
import {mailDelivery} from "../src/recovery.ts"
import {createTransport} from "nodemailer"
import test from "node:test"
import assert from "node:assert/strict"

test("mail sink receives single-use verification and reset links, expiry and revocation enforced",async t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  let now=0
  const inbox:string[]=[]
  async function waitFor(n:number) {
    for(let i=0;i<100 && inbox.length<n;i++) await delay(5)
    assert.equal(inbox.length,n)
  }
  const sink=createTransport({jsonTransport:true})
  const send=mailDelivery("https://example.test","test@example.test",async message=>{
    const result=await sink.sendMail(message)
    inbox.push(JSON.parse(result.message.toString()).text)
  })
  const handle=workspace(db,()=>now,undefined,send)
  const post=(path:string,body:object,token="")=>handle(new Request("http://localhost/api/"+path,{
    method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(body)
  }))
  const email="test@example.test",password="example-123456"
  const {token}=await (await post("fixture",{email,password,name:"Test",restaurant:"Example"})).json()
  const last=()=>inbox.at(-1)?.match(/#(verify|reset)=([a-f0-9]+)/)?.[2]
  assert.equal((await post("request-link",{email,purpose:"verify"})).status,202)
  await waitFor(1)
  const verify=last()
  assert.ok(verify)
  assert.equal((await post("consume-link",{code:verify})).status,200)
  assert.equal((await post("consume-link",{code:verify})).status,400)
  assert.equal(db.prepare("SELECT verified FROM accounts").get()?.verified,1)
  const reset={email,purpose:"reset"}
  await post("request-link",{...reset,email:"unknown@example.test"})
  assert.equal(inbox.length,1)
  await post("request-link",reset)
  await waitFor(2)
  const expired=last()
  now+=3600000
  const next="changed-123456"
  assert.equal((await post("consume-link",{code:expired,password:next})).status,400)
  await post("request-link",reset)
  await waitFor(3)
  const change={code:last(),password:next}
  assert.equal((await post("consume-link",change)).status,200)
  assert.equal((await post("consume-link",change)).status,400)
  assert.equal((await post("settings",{name:"failed"},token)).status,401)
  assert.equal((await post("login",{email,password})).status,401)
  assert.equal((await post("login",{email,password:next})).status,200)
})
