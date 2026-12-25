import {readFileSync,statSync} from "node:fs"
import {assignPlan} from "../src/plans.ts"
import {openStore} from "../src/store.ts"

const [database,file]=process.argv.slice(2)
if (!database || !file || !statSync(database).isFile()) throw Error("Expected an existing database and a provisioning JSON file")
const input=JSON.parse(readFileSync(file,"utf8"))
const db=openStore(database)
try {console.log(JSON.stringify(assignPlan(db,input)))} finally {db.close()}
