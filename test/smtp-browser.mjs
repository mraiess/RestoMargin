import {openStore} from "../src/store.ts"
import {createAccount} from "../src/accounts.ts"
import test from "node:test"
import assert from "node:assert/strict"
import {once} from "node:events"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {mkdtempSync,readFileSync,rmSync} from "node:fs"
import {spawn,execFileSync} from "node:child_process"
import {fileURLToPath} from "node:url"
import {createServer} from "node:net"
import {SMTPServer} from "smtp-server"
import {chromium} from "playwright-core"

test("browser receives verification and recovery links through isolated SMTPS",{timeout:25000},async t=>{
  const cwd=mkdtempSync(join(tmpdir(),"rm-mail-"))
  const cert=join(cwd,"cert.pem"),key=join(cwd,"key.pem")
  execFileSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-days","1","-subj","/CN=localhost",
    "-addext","subjectAltName=IP:127.0.0.1","-keyout",key,"-out",cert],{stdio:"ignore"})
  const mailbox=[]
  const smtp=new SMTPServer({secure:true,key:readFileSync(key),cert:readFileSync(cert),
    disableReverseLookup:true,onAuth(auth,session,callback){callback(null,{user:auth.username})},
    onData(stream,session,callback){
      let raw=""
      stream.on("data",chunk=>{raw+=chunk})
      stream.on("end",()=>{
        mailbox.push(raw.replace(/=\r?\n/g,"").replaceAll("=3D","="))
        callback()
      })
    }
  })
  await new Promise(resolve=>smtp.listen(0,"127.0.0.1",resolve))
  const probe=createServer().listen(0,"127.0.0.1")
  await once(probe,"listening")
  const port=probe.address().port
  await new Promise(resolve=>probe.close(resolve))
  const origin="https://127.0.0.1:"+port
  const runner=spawn(process.execPath,[fileURLToPath(new URL("../scripts/serve.ts",import.meta.url))],{
    cwd,env:{PATH:process.env.PATH,RM_PORT:String(port),RM_SITE_URL:origin,RM_TLS_KEY:key,RM_TLS_CERT:cert,
      NODE_EXTRA_CA_CERTS:cert,RM_MAIL_FROM:"test@example.test",
      RM_SMTP_URL:"smtps://sample:sample@127.0.0.1:"+smtp.server.address().port}
  })
  t.after(()=>{
    runner.kill()
    smtp.close()
    rmSync(cwd,{recursive:true})
  })
  runner.stderr.on("data",chunk=>process.stderr.write(chunk))
  await once(runner.stdout,"data",{signal:AbortSignal.timeout(5000)})
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM??"/usr/bin/chromium"})
  t.after(()=>browser.close())
  const context=await browser.newContext({ignoreHTTPSErrors:true})
  const page=await context.newPage()
  page.setDefaultTimeout(4000)
  const email="test@example.test"
  await page.goto(origin)
  const store=openStore(join(cwd,"restaurants.sqlite"))
  try {await createAccount(store,{email,name:"Sara",restaurant:"Atlas",password:"synthetic-only-123"})}
  finally {store.close()}
  await page.fill("#email",email)
  await page.fill("#password","synthetic-only-123")
  await page.click("#enter")
  await page.click("#logout")
  for (const purpose of ["verify","reset"]) {
    await page.goto(origin)
    await page.fill("#email",email)
    await page.click("#recovery summary")
    await page.click(purpose==="verify"?"#verify":"#forgot")
    for (let i=0;i<60 && !mailbox.length;i++) await new Promise(resolve=>setTimeout(resolve,50))
    const link=mailbox.shift()?.match(/https:\/\/127\.0\.0\.1:\d+\/#(?:verify|reset)=[a-f0-9]{64}/)?.[0]
    assert.ok(link?.startsWith(origin+"/#"+purpose+"="))
    const target=await page.context().newPage()
    await target.goto(link)
    if (purpose==="reset") await target.fill("#newPassword","changed-only-123")
    await target.click("#confirmLink")
    await target.waitForFunction(()=>document.querySelector("#linkStatus").textContent.length>0)
    assert.match(await target.innerText("#linkStatus"),/vérifiée|modifié/)
    await target.close()
  }
  await page.goto(origin)
  await page.fill("#email",email)
  await page.fill("#password","changed-only-123")
  await page.click("#enter")
  await page.waitForSelector("#summary strong")
})
