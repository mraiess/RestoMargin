import {snapshot} from "../src/backup.ts"
const [source,destination]=process.argv.slice(2)
if (!source || !destination) throw Error("Expected source database and new destination path")
await snapshot(source,destination)
console.log("Validated copy created at",destination)
