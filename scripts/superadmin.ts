import {readFileSync} from "node:fs"
import {bootstrap} from "../src/platform.ts"
import {openStore} from "../src/store.ts"
const email=process.argv[2]
if (!email || process.stdin.isTTY) throw Error("Provide the email as argument and password via standard input")
const db=openStore("restaurants.sqlite")
try {
  await bootstrap(db,email,readFileSync(0,"utf8").trimEnd())
  console.log("Super administrateur créé.")
} finally {db.close()}
