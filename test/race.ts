import {workerData,parentPort} from "node:worker_threads"
import {openStore,sell} from "../src/store.ts"
import {order,session} from "./fixtures.ts"
const {path,ticketId,gate} = workerData
const db = openStore(path)
if (Atomics.add(gate,0,1)===0) {
  if (Atomics.wait(gate,0,1,5000)==="timed-out") throw Error("Barrier timed out")
} else Atomics.notify(gate,0)
let result
try {
  sell(db,session,{...order,ticketId})
  result = "sold"
} catch(error) {result = (error as Error).message}
db.close()
parentPort!.postMessage(result)
