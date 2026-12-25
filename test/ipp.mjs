// Isolated local CUPS fixture. Never select a physical queue or the system default.
import {once} from "node:events"
import {execFileSync,spawn} from "node:child_process"
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs"
import {createServer} from "node:net"
import {join} from "node:path"
import {tmpdir} from "node:os"
import {setTimeout} from "node:timers/promises"
import assert from "node:assert/strict"

export async function softwarePrinter(t) {
  const reservation=createServer().listen(0,"127.0.0.1")
  await once(reservation,"listening")
  const port=reservation.address().port
  reservation.close()
  await once(reservation,"close")
  const spool=mkdtempSync(join(tmpdir(),"rm-print-"))
  const driver=join(spool,"simulate")
  writeFileSync(driver,`#!/bin/sh
folder=$(dirname "$0")
if mkdir "$folder/failed" 2>/dev/null; then exit 1; fi
cp "$1" "$folder/accepted.pdf"
`,{mode:0o700})
  const printer=spawn("ippeveprinter",["-n","localhost","-p",String(port),"-r","off","-d",spool,
    "-f","application/pdf","-c",driver,"--no-web-forms","RestoMargin test"],{cwd:spool,stdio:"ignore"})
  t.after(async()=>{
    if (printer.pid && printer.exitCode===null && !printer.signalCode) {
      printer.kill()
      await once(printer,"exit")
    }
    rmSync(spool,{recursive:true,force:true})
  })
  await once(printer,"spawn")
  const url="ipp://localhost:"+port+"/ipp/print"
  const settings={timeout:15000,env:{...process.env,LC_ALL:"C"},stdio:"pipe"}
  for (let n=0;n<30;n++) {
    await setTimeout(100)
    assert.equal(printer.exitCode,null,"Virtual printer exited")
    try {
      execFileSync("ipptool",["-4","-T","1",url,"get-printer-attributes.test"],settings)
      break
    } catch(error) {if (n===29) throw error}
  }
  return (pdf,retry)=>{
    const file=join(spool,"job.pdf")
    writeFileSync(file,pdf)
    const result=execFileSync("ipptool",["-4","-t","-T","4","-f",file,url,"print-job-and-wait.test"],settings)
    assert.match(String(result),retry?/job-state \(enum\) = completed/:/job-state \(enum\) = aborted/)
    if (retry) assert.ok(readFileSync(join(spool,"accepted.pdf")).equals(pdf))
  }
}
