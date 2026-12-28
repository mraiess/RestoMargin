import {snapshotWithStatus} from "../src/backup.ts"
const [source,destination]=process.argv.slice(2)
if (!source || !destination) throw Error("Expected source database and new destination path")
await snapshotWithStatus(source,destination)
console.log("Validated copy created at",destination)
