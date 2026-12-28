import {type DatabaseSync} from "node:sqlite"
import {casablanca} from "./calendar.ts"
import {logPlatform} from "./platform.ts"
import {transaction,type Session} from "./store.ts"
import {fields,text} from "./validation.ts"

export function grant(db:DatabaseSync,actor:string,input:unknown){
  const data=fields(input,["home","target","enabled"])
  const home=text(data.home),target=text(data.target)
  if(home===target || typeof data.enabled!=="boolean") throw Error("Invalid access")
  return transaction(db,()=>{
    const user=db.prepare(`SELECT a.id FROM accounts a JOIN users u USING(tenant,id)
      WHERE a.tenant=? AND u.role='owner' AND NOT EXISTS (
        SELECT 1 FROM changes c WHERE c.tenant=a.tenant AND c.kind='staff' AND c.reason='create' AND c.reference=a.id)`).get(home)
    const restaurant=db.prepare("SELECT enabled FROM restaurants WHERE tenant=?").get(target)
    if(!user || !restaurant || (data.enabled && !restaurant.enabled)) throw Error("Invalid restaurant")
    const result=db.prepare(data.enabled?"INSERT OR IGNORE INTO comparison_access VALUES (?,?,?)":
      "DELETE FROM comparison_access WHERE home=? AND owner=? AND target=?").run(home,user.id,target)
    if(result.changes) logPlatform(db,actor,(data.enabled?"comparison-grant:":"comparison-revoke:")+home,target)
    return {ok:true}
  })
}

export function grants(db:DatabaseSync,session:Session) {
  return db.prepare(`SELECT r.name,r.tenant,
    (SELECT max(seq) FROM stream WHERE tenant=r.tenant) revenue,
    (SELECT max(seq) FROM changes WHERE tenant=r.tenant AND kind IN ('waste','shift')) costs
    FROM comparison_access c JOIN restaurants r ON c.target=r.tenant
    WHERE c.home=? AND c.owner=? AND r.enabled=1 ORDER BY r.name,r.tenant`).all(session.tenant,session.user)
}

// Keep receipt IDs, dishes, actions and account details in the originating restaurant.
export function comparisons(db:DatabaseSync,session:Session){
  return grants(db,session).map(({tenant,name})=>{
    const days=new Map<string,{date:string,count:number,cash:number,margin:number,expenses:number,waste:number}>()
    function day(at:unknown){
      const date=casablanca(at).slice(0,10)
      const value=days.get(date)??{date,count:0,cash:0,margin:0,expenses:0,waste:0}
      days.set(date,value)
      return value
    }
    const sales=db.prepare(`SELECT t.at,t.cost,sum(c.delta) net FROM tickets t JOIN cash c
      ON c.tenant=t.tenant AND c.ticket=t.id WHERE t.tenant=? GROUP BY t.id`)
    for(const sale of sales.iterate(tenant)){
      const row=day(sale.at)
      row.count++
      row.cash+=Number(sale.net)
      row.margin+=Number(sale.net)-Number(sale.cost)
    }
    const spending=db.prepare(`SELECT kind,at,json_extract(details,'$.value') amount FROM changes
      WHERE tenant=? AND (kind='waste' OR (kind='shift' AND json_extract(details,'$.kind')='expense'))`)
    for(const change of spending.iterate(tenant)){
      const row=day(change.at)
      row[change.kind==="waste"?"waste":"expenses"]+=Number(change.amount)
    }
    if([...days.values()].some(d=>Object.values(d).some(n=>typeof n==="number" && !Number.isSafeInteger(n)))) throw Error("Invalid amount")
    return {name,days:[...days.values()]}
  })
}
