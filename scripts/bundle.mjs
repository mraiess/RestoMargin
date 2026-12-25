import "./build.mjs"
import {execFileSync} from "node:child_process"
import {mkdtempSync,rmSync} from "node:fs"
import {join,resolve} from "node:path"
import {tmpdir} from "node:os"

const cwd=mkdtempSync(join(tmpdir(),"rm-offline-"))
try {
  execFileSync("tar",["-xzf",resolve("dist/restomargin.tar.gz")],{cwd})
  execFileSync(process.execPath,[process.env.npm_execpath,"ci","--omit=dev","--ignore-scripts","--prefer-offline","--no-audit","--no-fund"],{cwd})
  execFileSync("tar",["-czf",resolve("dist/restomargin-offline.tar.gz"),"."],{cwd})
  console.log("Created dist/restomargin-offline.tar.gz for Node 24+")
} finally {rmSync(cwd,{recursive:true,force:true})}
