import {monitor} from "./monitor.ts"
import {kitchenBusy,estimate} from "./counter.ts"
import {settings,configure,suggest} from "./preferences.ts"
import {ingredient,recipe,inventory} from "./ingredients.ts"
import {comparisons,grant,grants} from "./comparison.ts"
import {recordWaste,wasteLog} from "./waste.ts"
import {displays} from "./kitchen.ts"
import {casablanca} from "./calendar.ts"
import {openOrders} from "./orders.ts"
import {logPlatform,restaurants} from "./platform.ts"
import {assignPlan,requireCapacity,planStatus,planRevision} from "./plans.ts"
import {changeDrawer,readDrawer,drawerClosed} from "./drawer.ts"
import {cashDay,saveCheck} from "./cash.ts"
import {recovery,type Delivery} from "./recovery.ts"
import {checkpoint,pending} from "./sync.ts"
import {sampleRestaurant} from "./preview.ts"
import {tickets,receiptReview,serviceHistory} from "./report.ts"
import {catalog,saveProduct,stockHistory,menu,refill} from "./catalog.ts"
import {randomBytes} from "node:crypto"
import type {DatabaseSync} from "node:sqlite"
import {api} from "./api.ts"
import {authenticate,createAccount,emailAddress} from "./accounts.ts"
import {operator,transaction,auditChange,type Session} from "./store.ts"
import {fields,reply,text} from "./validation.ts"

// The primary owner is registered at signup, never through a staff creation event.
// Existing cashier accounts (including the temporary sample) remain manageable.
const teamAccounts=`SELECT a.id,a.name,a.email,a.enabled,u.role FROM accounts a
  JOIN users u USING(tenant,id) WHERE a.tenant=? AND (u.role='cashier' OR EXISTS (
    SELECT 1 FROM changes c WHERE c.tenant=a.tenant AND c.kind='staff'
      AND c.reference=a.id AND c.reason='create'))`

export function workspace(main:DatabaseSync,now=Date.now,syncTenant?:string,delivery?:Delivery) {
  const previews=new Map<string,DatabaseSync>()
  function dispose(key:string) {
    sessions.delete(key)
    previews.get(key)?.close()
    previews.delete(key)
  }
  const sessions = new Map<string,Session & {expires:number,id:string,platform?:string}>()
  const attempts = new Map<string,{count:number,until:number}>()
  const links=delivery && recovery(main,delivery,now,account=>{
    for (const [key,item] of sessions) {
      if (item.user===account.user && item.tenant===account.tenant) dispose(key)
    }
  })
  const service = api(main,sessions)
  const screens=displays(main,previews,sessions,now)
  function issue(session:Session,demo?:DatabaseSync,platform?:string,expires?:number) {
    const token = randomBytes(32).toString("hex")
    if (demo) previews.set(token,demo)
    sessions.set(token,{...session,platform,id:randomBytes(16).toString("hex"),expires:expires??now()+(demo?1800000:8*3600000)})
    return reply({token})
  }
  return async (request:Request)=>{
    const path = new URL(request.url).pathname
    const post = request.method==="POST"
    const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1]??""
    for (const [key,item] of sessions) if (item.expires<=now()) dispose(key)
    const db=previews.get(token)??main
    try {
      if (post && request.headers.get("content-type")?.split(";")[0]!=="application/json") return reply({},415)
      if (["/api/screens","/api/mirror","/api/board","/api/track","/api/pair","/api/claim"].includes(path)) return await screens(path,token,request)
      if (links && db===main && post && ["/api/request-link","/api/consume-link"].includes(path)) {
        return await links(await request.json(),path==="/api/consume-link")
      }
      if (post && path==="/api/preview") {
        if (previews.size>=5) return reply({},429)
        const {role="owner"}=fields(await request.json(),["role"])
        if (role!=="cashier" && role!=="owner") return reply({},400)
        const sample=sampleRestaurant()
        return issue(role==="cashier"?sample.till:sample.owner,sample.db)
      }
      if (db!==main && ["/api/signup","/api/login"].includes(path)) return reply({},403)
      if (post && path==="/api/signup") return reply({},403)
      if (post && path==="/api/login") {
        const data = fields(await request.json(),["email","password"])
        const email = emailAddress(data.email)
        for (const [key,item] of attempts) if (item.until<=now()) attempts.delete(key)
        const limit = attempts.get(email)??{count:0,until:now()+15*60000}
        if (limit.count>=5) return reply({},429)
        attempts.set(email,{...limit,count:limit.count+1})
        const account = await authenticate(db,email,data.password)
        if (!account) return reply({},401)
        attempts.delete(email)
        return issue(account)
      }
      const session = sessions.get(token)
      if (!session) return reply({},401)
      if (post && path==="/api/logout") {
        dispose(token)
        return reply({ok:true})
      }
      const platform=session.tenant===""
      if (path==="/api/platform-return" && post && session.platform) {
        dispose(token)
        return issue({tenant:"",user:session.platform},undefined,undefined,session.expires)
      }
      if (platform) {
        if(path==="/api/monitor" && request.method==="GET"){
          const staff=Array.from(sessions).filter(([key,s])=>s.tenant && !s.platform && !previews.has(key)).map(([,s])=>s)
          return reply(monitor(main,now(),syncTenant,staff))
        }
        if (path==="/api/me" && !post) return reply({role:"superadmin",name:session.user})
        if (path==="/api/restaurants") {
          if (request.method==="GET") return reply(restaurants(db))
          if (post) {
            const data=await request.json()
            if (sessions.get(token)!==session) return reply({},401)
            const {tenant}=await createAccount(db,data,undefined,session.user)
            return reply({tenant})
          }
        }
        if (post && path==="/api/comparison-access") {
          const data=await request.json()
          if(sessions.get(token)!==session) return reply({},401)
          return reply(grant(db,session.user,data))
        }
        if (post && path==="/api/platform-plan") {
          const {tenant,name,staff,products,reason,id,previous}=fields(await request.json(),
            ["tenant","name","staff","products","reason","id","previous"])
          if (sessions.get(token)!==session) return reply({},401)
          return reply(assignPlan(db,{tenant,operator:session.user,plan:name,plans:[{name,staff,products}],reason,id,previous}))
        }
        if (post && (path==="/api/manage" || path==="/api/restaurant-access")) {
          const manage=path==="/api/manage"
          const data=fields(await request.json(),manage?["tenant"]:["tenant","enabled"])
          const tenant=text(data.tenant)
          if (sessions.get(token)!==session) return reply({},401)
          const actor="Super administrateur"
          transaction(db,()=>{
            const row=db.prepare("SELECT enabled FROM restaurants WHERE tenant=?").get(tenant)
            if (!row || (manage && !row.enabled)) throw Error("Invalid restaurant")
            if (manage) {
              db.prepare("INSERT OR IGNORE INTO users VALUES (?,?,'owner')").run(tenant,actor)
              logPlatform(db,session.user,"manage",tenant)
            } else {
              if (typeof data.enabled!=="boolean") throw Error("Invalid access")
              db.prepare("UPDATE restaurants SET enabled=? WHERE tenant=?").run(Number(data.enabled),tenant)
              logPlatform(db,session.user,data.enabled?"enable":"suspend",tenant)
            }
          })
          if (manage) {
            dispose(token)
            return issue({tenant,user:actor},undefined,session.user,session.expires)
          }
          if (!data.enabled) for (const [key,item] of sessions) if (item.tenant===tenant) dispose(key)
          return reply({ok:true})
        }
        return reply({},403)
      }
      if (["/api/monitor","/api/comparison-access","/api/platform-plan","/api/restaurants","/api/manage","/api/restaurant-access","/api/platform-return"].includes(path)) return reply({},403)
      if (!db.prepare("SELECT enabled FROM restaurants WHERE tenant=?").get(session.tenant)?.enabled) {
        dispose(token)
        return reply({},401)
      }
      const {role} = operator(db,session)
      if (path==="/api/revision" && request.method==="GET") {
        if (role!=="owner") return reply({},403)
        const state=db.prepare(`SELECT
          (SELECT max(seq) FROM stream WHERE tenant=?) ledger,
          (SELECT max(seq) FROM changes WHERE tenant=?) edits`).get(session.tenant,session.tenant)
        const active=[...sessions.entries()].filter(([key,item])=>
          (previews.get(key)??main)===db && item.tenant===session.tenant && item.user===session.user
        ).map(([,item])=>item.id)
        const asOf=new Date(now()).toISOString()
        return reply({revision:JSON.stringify([state,active,grants(db,session).map(({name,revenue,costs})=>[name,revenue,costs]),planRevision(db,session.tenant)]),asOf,local:casablanca(asOf)})
      }
      if (["/api/sessions","/api/settings","/api/revoke"].includes(path)) {
        if (role!=="owner") return reply({},403)
        if (path==="/api/sessions" && request.method==="GET") {
          const active=[]
          for (const [key,item] of sessions) {
            if ((previews.get(key)??main)===db && item.user===session.user && item.tenant===session.tenant) {
              active.push({id:item.id,current:key===token,expires:item.expires})
            }
          }
          return reply(active)
        }
        if (post && path==="/api/revoke") {
          const id=text(fields(await request.json(),["id"]).id)
          for (const [key,item] of sessions) {
            if ((previews.get(key)??main)===db && key!==token && item.id===id && item.user===session.user && item.tenant===session.tenant) {
              sessions.delete(key)
              return reply({ok:true})
            }
          }
          return reply({},404)
        }
        if (post && path==="/api/settings") {
          const name=text(fields(await request.json(),["name"]).name).trim()
          transaction(db,()=>{
            db.prepare("UPDATE restaurants SET name=? WHERE tenant=?").run(name,session.tenant)
            auditChange(db,session,"settings",session.tenant,"rename",{name})
          })
          return reply({name})
        }
        return reply({},405)
      }
      if (path==="/api/plan") {
        if (role!=="owner") return reply({},403)
        if (request.method!=="GET") return reply({},405)
        return reply(planStatus(db,session.tenant))
      }
      if (path==="/api/shift") {
        if (post) return reply(changeDrawer(db,session,await request.json()))
        if (request.method==="GET") return reply(readDrawer(db,session))
        return reply({},405)
      }
      if (path==="/api/cash") {
        if (role!=="owner") return reply({},403)
        const params=new URL(request.url).searchParams
        if (post && !params.size) return reply(saveCheck(db,session,await request.json()))
        if (request.method!=="GET") return reply({},405)
        if (params.size!==1) return reply({},400)
        return reply(cashDay(db,session,text(params.get("date"))))
      }
      if (path==="/api/tickets" && request.method==="GET") return reply(tickets(db,session))
      if (path==="/api/stock" && request.method==="GET") return reply(stockHistory(db,session))
      if (path==="/api/catalog") {
        if (role!=="owner") return reply({},403)
        if (post) return reply(saveProduct(db,session,await request.json()))
        if (request.method==="GET") return reply(catalog(db,session))
      }
      if (path==="/api/menu" && request.method==="GET") {
        return reply(menu(db,session.tenant))
      }
      if(post && ["/api/preferences","/api/suggest"].includes(path)){
        const data=await request.json()
        if(sessions.get(token)!==session) return reply({},401)
        return reply(path==="/api/preferences"?configure(db,session,data):suggest(db,session.tenant,data))
      }
      if(post && ["/api/ingredient","/api/recipe"].includes(path)){
        if(role!=="owner") return reply({},403)
        const data=await request.json()
        if(sessions.get(token)!==session) return reply({},401)
        return reply((path==="/api/ingredient"?ingredient:recipe)(db,session,data))
      }
      if (path==="/api/waste" && post) {
        if(role!=="owner") return reply({},403)
        return reply(recordWaste(db,session,await request.json()))
      }
      if (path==="/api/refill" && post) {
        if (role!=="owner") return reply({},403)
        return reply(refill(db,session,await request.json()))
      }
      if (path==="/api/receipt" && post) {
        const {ticketId}=fields(await request.json(),["ticketId"])
        const result=receiptReview(db,session,text(ticketId))
        return result?reply(result):reply({},404)
      }
      if (path==="/api/insights" && request.method==="GET") {
        if (role!=="owner") return reply({},403)
        const expenses=db.prepare(`SELECT at,json_extract(details,'$.value') value FROM changes
          WHERE tenant=? AND kind='shift' AND json_extract(details,'$.kind')='expense'`).all(session.tenant)
        return reply({settings:settings(db,session.tenant),inventory:inventory(db,session),serviceHistory:serviceHistory(db,session),comparisons:comparisons(db,session),waste:wasteLog(db,session.tenant),expenses:expenses.map(e=>({...e,local:casablanca(e.at)})),orders:openOrders(db,session),review:readDrawer(db,session).state==="review"})
      }
      if (path==="/api/staff" || path==="/api/access") {
        if (role!=="owner") return reply({},403)
        if (path==="/api/staff" && request.method==="GET") {
          const team=db.prepare(teamAccounts+" ORDER BY a.name,a.email").all(session.tenant)
          return reply(team.map(member=>({...member,current:member.id===session.user})))
        }
        if (!post) return reply({},405)
        const data = await request.json()
        if (path==="/api/staff") {
          await createAccount(db,data,session)
          return reply({ok:true})
        }
        const {id,enabled} = fields(data,["id","enabled"])
        const user = text(id)
        if (typeof enabled!=="boolean") return reply({},400)
        const updated = transaction(db,()=>{
          if (user===session.user) return 0
          if (enabled && db.prepare("SELECT 1 FROM accounts WHERE tenant=? AND id=? AND enabled=0").get(session.tenant,user)) {
            requireCapacity(db,session.tenant,"staff")
          }
          const result = db.prepare(`UPDATE accounts SET enabled=? WHERE tenant=? AND id=?
            AND id IN (SELECT id FROM (${teamAccounts}))`)
            .run(Number(enabled),session.tenant,user,session.tenant)
          if (result.changes) auditChange(db,session,"staff",user,"access",{enabled})
          return result.changes
        })
        if (!updated) return reply({},404)
        if (!enabled) for (const [key,item] of sessions) {
          if ((previews.get(key)??main)===db && item.tenant===session.tenant && item.user===user) dispose(key)
        }
        return reply({ok:true})
      }
      if (request.method==="GET" && path==="/api/me") {
        if (session.platform) return reply({role:"owner",platform:true,name:session.user,restaurantId:session.tenant,
          restaurant:db.prepare("SELECT name FROM restaurants WHERE tenant=?").get(session.tenant)!.name})
        const profile = db.prepare(`SELECT a.name,a.email,a.verified,r.name restaurant FROM accounts a
          JOIN restaurants r USING(tenant) WHERE a.tenant=? AND a.id=?`).get(session.tenant,session.user)
        const sync=syncTenant===session.tenant && db===main ?
          {pending:pending(db,session.tenant),at:checkpoint(db,session.tenant)?.at || null}:null
        const prefs=settings(db,session.tenant)
        return reply({...profile,busy:role==="cashier"?kitchenBusy(db,session.tenant,now()):undefined,wait:role==="cashier"?estimate(db,session.tenant,now()):undefined,brand:prefs.brand,suggestions:prefs.rules.length>0,role,sync,drawerClosed:drawerClosed(db,session.tenant),restaurantId:role==="owner"?session.tenant:undefined})
      }
      return await (db===main?service:api(db,sessions))(request)
    } catch(error) {
      const message = (error as Error).message
      if (error instanceof SyntaxError || message.startsWith("Invalid")) return reply({},400)
      if (message==="Quota reached") return reply({},422)
      if (message==="Forbidden") return reply({},403)
      if (message.endsWith("conflict")) return reply({},409)
      return reply({},503)
    }
  }
}
