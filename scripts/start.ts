import {replicate} from "../src/sync.ts"
import {randomBytes} from "node:crypto"
import {application,server} from "../src/http.ts"
import {openStore,transaction} from "../src/store.ts"

const db = openStore("demo.sqlite")
transaction(db,()=>db.exec(`
  INSERT OR IGNORE INTO tenants VALUES ('demo');
  INSERT OR IGNORE INTO users VALUES ('demo','till','cashier'),('demo','owner','owner');
  INSERT OR IGNORE INTO menu VALUES
    ('demo','T01','Tacos poulet',3500,1450,2),
    ('demo','T02','Tacos mixte',4200,2000,5),
    ('demo','B01','Burger maison',3900,1900,4),
    ('demo','F01','Frites',1200,400,8),
    ('demo','J01','Jus d’orange',1600,700,6),
    ('demo','E01','Eau minérale',600,300,0);
`))
const token = randomBytes(32).toString("hex")
const user = process.argv.includes("--owner") ? "owner" : "till"
const owner = user==="owner"
const sessions = new Map([[token,{tenant:"demo",user,reportOnly:owner}]])
const serving = owner ? openStore("owner.sqlite") : db
if (owner) {
  serving.exec("INSERT OR IGNORE INTO tenants VALUES ('demo'); INSERT OR IGNORE INTO users VALUES ('demo','till','cashier'),('demo','owner','owner')")
  function refresh() {
    try { replicate(db,serving,"demo") }
    catch { console.warn("Owner copy unavailable. Retrying in five seconds.") }
  }
  refresh()
  setInterval(refresh,5000).unref()
}
const port = user==="owner" ? 3101 : 3100
server(application(serving,sessions)).listen(port,"127.0.0.1",()=>{
  console.log("Local demo •",user,"• http://127.0.0.1:"+port,"\nSession key",token)
})
