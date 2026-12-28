import {customize} from "./customize.mjs"
import {stockroom} from "./inventory.mjs"
import {replay} from "./replay.mjs"
import {offers} from "./promotion.mjs"
import {insightViews} from "./insight.mjs"
import {performanceViews} from "./performance.mjs"
import {launchScreen,drawQR,applyBrand} from "./screens.mjs"
import {tr,locale} from "./language.mjs"
import {shiftControls,managerReview} from "./shift.mjs"
import {cashReview} from "./cash.mjs"
import {recoveryControls} from "./recovery.mjs"
import {charts,series,rankDishes} from "./analytics.mjs"
import {filterTickets,summarize,download} from "./export.mjs"
import {operations} from "./operations.mjs"
import {mount,mad,tender,ticketReference,serviceLabel,canonicalReference} from "./app.mjs"

const date = (value,local)=>new Date(local?local+"Z":value).toLocaleString(locale,{timeZone:local?"UTC":"Africa/Casablanca",dateStyle:"short",timeStyle:"short"})
const roles={superadmin:"Super admin",cashier:tr("Caissier"),owner:tr("Administrateur")}
const actions = {expense:tr("Dépense"),cancel:tr("Annulation"),refund:tr("Remboursement"),openDrawer:tr("Ouverture du tiroir"),discount:tr("Remise")}
const pages = ["overview","catalog","stockHistory","sales","cashReview","team","settings"]
const matches = (text,query)=>text.toLowerCase().includes(query.trim().toLowerCase())

export function site(document,send,options={}) {
  const plots=charts(document)
  let period=7
  const initial = document.body.cloneNode(true)
  const get = id=>document.getElementById(id)
  const value = id=>get(id).value.trim()
  function el(tag,content,cls) {
    const node = document.createElement(tag)
    node.textContent = content
    if (cls) node.className = cls
    return node
  }
  function button(label,fn) {
    const node = el("button",label,"quiet")
    node.type = "button"
    node.onclick = fn
    return node
  }
  function row(...parts) {
    const node = el("div","","line")
    node.append(...parts)
    return node
  }
  function list(id,rows,empty) {
    get(id).replaceChildren(...(rows.length?rows:[el("p",empty,"muted")]))
  }
  let token="",editing=null,timer,closed=false
  let products=[],tickets=[],staff=[],stock=[],report,insights
  async function request(path,body) {
    const response = await send("/api/"+path,{
      method:body?"POST":"GET",body:JSON.stringify(body),signal:AbortSignal.timeout(12000),
      headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"}
    })
    if (!response.ok) {
      const errors = {400:tr("Vérifiez les champs et les montants."),401:tr("Identifiants invalides ou session expirée."),
        403:tr("Accès refusé."),409:["catalog","refill","waste","ingredient","recipe","preferences"].includes(path)?tr("Référence existante ou stock modifié. Actualisez puis rouvrez le produit."):tr("Cette adresse est déjà utilisée."),
        422:tr("Limite de la formule atteinte. Consultez les paramètres du restaurant."),
        429:tr("Trop de tentatives. Réessayez dans 15 minutes.")}
      if (token && [401,403].includes(response.status)) reset()
      throw Object.assign(Error(errors[response.status]??tr("Service indisponible. Réessayez.")),{status:response.status})
    }
    return response.json()
  }
  recoveryControls(document,request,options.hash)
  options.hash=""
  function reset(nextToken) {
    if (closed) return
    closed=true
    plots.destroy()
    player.stop()
    stopDisplay?.()
    clearInterval(timer)
    clearInterval(countdown)
    token=""
    document.body.replaceWith(initial)
    const resume=site(document,send,options)
    if (nextToken) return resume(nextToken)
  }
  const pair=get("pairDialog")
  let countdown,display,stopDisplay
  for(const control of document.querySelectorAll(".pairing")){
    control.onclick=()=>{
      get("pairQR").hidden=true
      get("pairNote").textContent=""
      get("pairLocal").hidden=!["localhost","127.0.0.1","[::1]"].includes(location.hostname)
      pair.showModal()
    }
  }
  get("pairClose").onclick=()=>pair.close()
  pair.onclose=()=>clearInterval(countdown)
  for(const [id,scope,title] of [["pairCounter","counter",tr("Écran client")],["pairCook","kitchen",tr("Cuisine")],["pairGuest","pickup",tr("Retrait")]]){
    get(id).onclick=async()=>{
      clearInterval(countdown)
      get("pairQR").hidden=true
      get("pairCounter").disabled=get("pairCook").disabled=get("pairGuest").disabled=true
      try{
        const {code}=await request("pair",{scope})
        if(scope==="counter") display?.()
        if(closed || !pair.open) return
        drawQR(get("pairQR"),location.origin+"/"+scope+"?lang="+document.documentElement.lang+"#pair-"+code)
        const stop=Date.now()+90000
        const update=()=>{
          const left=Math.ceil((stop-Date.now())/1000)
          get("pairNote").textContent=left>0?title+" · "+left+" s":tr("Code expiré")
          if(left<=0){get("pairQR").hidden=true;clearInterval(countdown)}
        }
        update()
        countdown=setInterval(update,1000)
      }catch(e){if(!closed) get("pairNote").textContent=e.message}
      finally {if(!closed) get("pairCounter").disabled=get("pairCook").disabled=get("pairGuest").disabled=false}
    }
  }
  let restaurants=[]
  const platformStatus=get("platformStatus")
  async function platformAction(action) {
    platformStatus.textContent=""
    try {await action()} catch(error) {platformStatus.textContent=error.message}
  }
  function editTier(r) {
    const dialog=get("tierDialog")
    get("tierHeading").textContent=tr("Formule · ")+r.name
    get("tierName").value=r.plan??""
    get("tierStaff").value=r.staff??""
    get("tierProducts").value=r.products??""
    get("tierReason").value=get("tierError").textContent=""
    get("closeTier").onclick=()=>dialog.close()
    get("tierForm").onsubmit=async event=>{
      event.preventDefault()
      const save=get("applyTier")
      if (save.disabled) return
      save.disabled=true
      try {
        await request("platform-plan",{tenant:r.tenant,previous:r.revision,id:crypto.randomUUID(),
          name:value("tierName"),staff:Number(value("tierStaff")),products:Number(value("tierProducts")),reason:value("tierReason")})
        dialog.close()
        platformStatus.textContent=tr("Formule enregistrée.")
        await loadRestaurants()
      } catch(error) {
        get("tierError").textContent=error.status===409?tr("Formule modifiée. Fermez et actualisez."):error.message
      } finally {save.disabled=false}
    }
    dialog.showModal()
  }
  function editAccess(source) {
    const dialog=get("grantDialog")
    get("beneficiary").textContent=source.name+" · "+source.manager+" · "+source.email
    get("grantError").textContent=""
    get("closeGrants").onclick=()=>dialog.close()
    list("grantTargets",restaurants.filter(r=>r.tenant!==source.tenant).map(r=>{
      const enabled=source.comparisons.includes(r.tenant)
      const action=button(enabled?tr("Retirer l’accès"):tr("Accorder l’accès"),async()=>{
        if(!document.defaultView.confirm((enabled?tr("Retirer l’accès"):tr("Accorder l’accès"))+" · "+source.email+" → "+r.name+" ?")) return
        action.disabled=true
        try{
          await request("comparison-access",{home:source.tenant,target:r.tenant,enabled:!enabled})
          await loadRestaurants()
          if(!closed && dialog.open) editAccess(restaurants.find(x=>x.tenant===source.tenant))
        }catch(error){
          get("grantError").textContent=error.message
          action.disabled=false
        }
      })
      action.disabled=!enabled && (!r.enabled || !source.enabled)
      return row(el("b",r.name),el("small",r.email),action)
    }),tr("Aucun autre restaurant."))
    if(!dialog.open) dialog.showModal()
  }
  function renderRestaurants() {
    const active=restaurants.filter(r=>r.enabled)
    const stats=get("platformStats")
    stats.replaceChildren()
    for (const [count,label] of [[restaurants.length,"Restaurants"],[active.length,tr("En activité")],
      [active.reduce((sum,r)=>sum+r.cashiers,0),tr("Caissiers actifs")]]) {
      const item=el("div","")
      item.append(el("strong",String(count)),el("span",label))
      stats.append(item)
    }
    const query=value("restaurantSearch")
    const visible=restaurants.filter(r=>matches([r.name,r.manager,r.email].join(" "),query))
    list("restaurantRows",visible.map(r=>{
      const info=el("div","")
      info.append(el("b",r.name),el("small",r.manager+" · "+r.email),
        el("small",(r.plan??tr("Pilote"))+tr(" · Caissiers : ")+r.cashiers))
      if (r.enabled) {
        const steps=[!r.hasMenu && tr("Menu à créer"),!r.cashiers && tr("Caissier à ajouter"),!r.hasSale && tr("Première vente")].filter(Boolean)
        info.append(el("small",steps.length?steps.join(" · "):tr("Configuration terminée"),"setupStatus"))
      }
      const manage=button(tr("Gérer"),()=>platformAction(async()=>{
        const auth=await request("manage",{tenant:r.tenant})
        if (!closed) await reset(auth.token)
      }))
      manage.disabled=!r.enabled
      const toggle=button(r.enabled?tr("Suspendre"):tr("Réactiver"),()=>platformAction(async()=>{
        if (r.enabled && !document.defaultView.confirm(tr("Suspendre ")+r.name+tr(" et déconnecter toute son équipe ?"))) return
        toggle.disabled=true
        try {
          await request("restaurant-access",{tenant:r.tenant,enabled:!r.enabled})
          await loadRestaurants()
        } finally {toggle.disabled=false}
      }))
      return row(info,el("span",r.enabled?tr("Actif"):tr("Suspendu"),r.enabled?"roleTag":"danger"),manage,button(tr("Formule"),()=>editTier(r)),button(tr("Comparaisons"),()=>editAccess(r)),toggle)
    }),query?tr("Aucun résultat."):tr("Créez votre premier restaurant pour commencer."))
  }
  function renderHealth(data) {
    const {backup,sync}=data
    const unset=tr("Aucune preuve disponible")
    const shown=at=>at?date(at):"—"
    function card(label,status,detail,alert=false){
      const box=el("div","","signal"+(alert?" attention":""))
      box.append(el("small",label),el("strong",status),el("small",detail))
      return box
    }
    const target=restaurants.find(r=>r.tenant===sync?.tenant)?.name??""
    const state=!sync?tr("Non configurée"):sync.pending?tr("En attente"):!sync.at?tr("Sans confirmation"):
      sync.stale?tr("Confirmation ancienne"):tr("À jour")
    const last=!backup?unset:backup.failed?tr("Échec de la copie"):backup.stale?tr("Plus de 24 h"):tr("Copie vérifiée")
    const age=Math.floor(data.uptime/60)
    get("healthTime").textContent=shown(data.now)+" · Casablanca"
    get("signals").replaceChildren(
      card(tr("Version du serveur"),data.build,"Node "+data.runtime+" · "+tr("Schéma")+" "+data.schema),
      card(tr("Temps de fonctionnement"),Math.floor(age/60)+" h "+age%60+" min",tr("Depuis le démarrage du service")),
      card(tr("Synchronisation"),state,sync?[target,shown(sync.at)].filter(Boolean).join(" · "):tr("Service local"),sync && (sync.pending || !sync.at || sync.stale)),
      card(tr("Sauvegarde"),last,backup?tr("Dernière copie vérifiée")+" · "+shown(backup.verified)+
        (backup.failed?" · "+tr("Essai")+" "+shown(backup.attempt):""):tr("Aucune copie enregistrée ici"),!backup || backup.failed || backup.stale))
    const activity=new Map(data.activity.map(r=>[r.tenant,r]))
    list("activityRows",restaurants.map(r=>{
      const site=activity.get(r.tenant)
      return row(el("b",r.name),el("span",tr("Dernière vente")+" · "+shown(site?.lastSale)),
        el("span",tr("Sessions du personnel")+" · "+(site?.sessions??0)))
    }),tr("Aucun restaurant."))
  }
  async function loadRestaurants() {
    const [sites,info]=await Promise.all([request("restaurants"),request("monitor")])
    if(closed) return
    restaurants=sites
    renderRestaurants()
    renderHealth(info)
  }
  get("restaurantSearch").oninput=renderRestaurants
  get("refreshRestaurants").onclick=()=>platformAction(loadRestaurants)
  get("returnPlatform").onclick=()=>platformAction(async()=>{
    const auth=await request("platform-return",{})
    if (!closed) await reset(auth.token)
  })
  get("newRestaurant").onsubmit=event=>{
    event.preventDefault()
    const submit=get("createRestaurant")
    if (submit.disabled) return
    submit.disabled=true
    return platformAction(async()=>{
      const restaurant=value("restaurant")
      await request("restaurants",{restaurant,name:value("fullName"),email:value("ownerEmail"),password:get("ownerPassword").value})
      if (closed) return
      for (const id of ["restaurant","fullName","ownerEmail","ownerPassword","restaurantSearch"]) get(id).value=""
      platformStatus.textContent=restaurant+tr(" · Accès administrateur créé.")
      await loadRestaurants()
    }).finally(()=>{submit.disabled=false})
  }
  get("logout").onclick=async ()=>{
    const revoke=request("logout",{}).catch(()=>{})
    reset()
    await revoke
  }
  get("preview").onclick=event=>login(event,"owner")
  get("previewTill").onclick=event=>login(event,"cashier")
  get("auth").onsubmit=event=>login(event,false)
  let drawer,refreshMenu
  let cashierOptions
  function connection(profile) {
    if(closed) return
    applyBrand(document,profile.brand)
    cashierOptions?.(profile.suggestions)
    get("eta").hidden=!profile.wait && !profile.busy
    if(profile.busy) get("eta").textContent=tr("Cuisine chargée · vérifiez le délai")
    else if(profile.wait) get("eta").textContent=tr("Attente estimée")+" · "+profile.wait.low+"–"+profile.wait.high+" min"
    if (closed) return
    drawer?.state(profile.drawerClosed)
    const sync=profile.sync
    get("sync").textContent=!sync?tr("Caisse locale · MAD"):
      (sync.pending?tr("Synchronisation en attente. "):"")+(sync.at?tr("Dernière synchronisation · ")+date(sync.at):tr("Aucune synchronisation"))
  }
  async function login(event,preview,resume) {
    event?.preventDefault()
    if (get("enter").disabled) return
    get("enter").disabled=get("preview").disabled=get("previewTill").disabled=true
    get("authError").textContent=""
    try {
      const data={email:value("email"),password:get("password").value}
      token=resume??(await (preview?request("preview",{role:preview}):request("login",data))).token
      get("password").value=""
      const profile=await request("me")
      if (!Object.hasOwn(roles,profile.role)) throw Error(tr("Rôle non reconnu."))
      const owner=profile.role==="owner"
      get("returnPlatform").hidden=!profile.platform
      if (profile.role==="superadmin") {
        await loadRestaurants()
        if (closed) return
        get("place").textContent=tr("Plateforme")
        get("accountRole").textContent=roles.superadmin
        get("initials").textContent="SA"
        get("person").textContent=profile.name
        get("welcome").hidden=true
        get("workspace").hidden=get("platform").hidden=false
        if (options.poll) timer=setInterval(()=>loadRestaurants().catch(()=>{platformStatus.textContent=tr("Connexion indisponible.")}),30000)
        return
      }
      get("screenKitchen").hidden=false
      get("screenKitchen").onclick=()=>launchScreen(request,"kitchen").catch(e=>{
        if(!closed) get(owner?"error":"message").textContent=e.message
      })
      get("accountRole").textContent=roles[profile.role]
      get("place").textContent=profile.restaurant
      get("newName").value=profile.restaurant
      get("restaurantId").textContent=owner?tr("Identifiant de synchronisation · ")+profile.restaurantId:""
      get("person").textContent=profile.name
      get("initials").textContent=profile.name.split(/\s+/).slice(0,2).map(word=>word[0]).join("").toUpperCase()
      get("demoBadge").hidden=!preview
      get("workspace").classList.toggle("owner",owner)
      if (owner) {
        await refresh()
        show("overview")
      } else {
        const connect=mount(document,send,undefined,preview?undefined:options.storage,options.print,(doc,sendAction,storage,key)=>{
          drawer=shiftControls(doc,request,storage,key)
          const note=operations(doc,sendAction,storage,key,drawer.refresh)
          return receipt=>{note(receipt);drawer.refresh()}
        })
        await connect(token)
        refreshMenu=connect.refreshMenu
        cashierOptions=connect.suggestions
        display=connect.display
        stopDisplay=connect.stopDisplay
        get("pairCounter").hidden=false
        get("openCounter").onclick=()=>{
          display()
          launchScreen(request,"counter").catch(e=>get("message").textContent=e.message)
        }
        connection(profile)
      }
      get("counter").hidden=owner
      get("management").hidden=!owner
      get("welcome").hidden=true
      get("workspace").hidden=false
      if (options.poll) timer=setInterval(async ()=>{
        try {
          if (owner) await refresh(true)
          else {connection(await request("me"));await refreshMenu?.()}
        } catch {if(!closed) get(owner?"fresh":"sync").textContent=tr("Hors ligne · données à vérifier")}
      },15000)
    } catch(error) {
      get("authError").textContent=error.message
    } finally {get("enter").disabled=get("preview").disabled=get("previewTill").disabled=false}
  }

  const review=managerReview(document,request,{el,row,date})
  const loadCash=today=>Promise.all([review(),journal(today)])
  const journal=cashReview(document,request,async id=>{
    const find=()=>tickets.find(t=>t.receipt.ticketId===id)
    if (!find()) {
      try {await refresh()} catch { /* Keep the journal available for retry. */ }
    }
    if (closed || get("cashReview").hidden) return
    const ticket=find()
    if (ticket) inspect(ticket)
    else get("error").textContent=tr("Ticket indisponible. Actualisez pour réessayer.")
  },{date,actions,el,row,button})
  function show(page) {
    for (const name of pages) {
      get(name).hidden=name!==page
      get("nav-"+name).setAttribute("aria-pressed",String(name===page))
    }
    const active=get("nav-"+page)
    get("pageTitle").textContent=active.textContent.trim()
    const nav=active.parentElement
    if (nav.scrollWidth>nav.clientWidth) nav.scrollLeft=active.offsetLeft-(nav.clientWidth-active.offsetWidth)/2
    get("error").textContent=""
    if (page==="cashReview") return loadCash(report.local.slice(0,10))
  }
  for (const page of pages) get("nav-"+page).onclick=()=>show(page)
  get("reviewCash").onclick=()=>{show("cashReview");get("pageTitle").scrollIntoView?.({block:"start"})}

  let inspecting
  function inspect(ticket,update=false) {
    inspecting=ticket.receipt.ticketId
    if (!update) show("sales")
    const {receipt,at,operator,events,cash,cost,margin}=ticket
    const details=get("details")
    details.hidden=false
    details.replaceChildren(row(el("strong",tr("Ticket")),button(tr("Fermer"),()=>details.hidden=true)),
      ticketReference(document,receipt.ticketId),
      el("p",date(at,ticket.local)+" · "+operator,"muted"))
    if (receipt.number) details.append(el("strong","#"+receipt.number))
    if (receipt.startedAt) details.append(el("p",tr("Commande")+" · "+date(receipt.startedAt,ticket.started)+" → "+tr("Payée à")+" "+date(at,ticket.local)))
    const prep=receipt.preparation
    if (prep) details.append(el("p",[serviceLabel(prep),prep.without && tr("Sans ")+prep.without,prep.note].filter(Boolean).join(" · ")))
    for (const line of receipt.items) details.append(row(el("span",(prep?.extras.includes(line.sku)?tr("Supplément · "):"")+line.quantity+" × "+line.name),el("b",mad(line.quantity*line.unitPrice))))
    for (const event of events) details.append(el("p",actions[event.kind]+" · "+event.reason+" · "+mad(event.value)))
    for (const [label,n] of [["Total",receipt.total],[tr("Espèces reçues"),receipt.tender],[tr("Rendu"),receipt.change],[tr("Ventes nettes"),cash],[tr("Coût d’achat"),cost],[tr("Marge brute"),margin]]) {
      details.append(row(el("span",label),el("strong",mad(n))))
    }
    if (!update) details.scrollIntoView?.({block:"nearest"})
  }
  function ticketRow(ticket) {
    const info=el("div","")
    if (ticket.receipt.number) info.append(el("strong","#"+ticket.receipt.number+" · "))
    info.append(el("b",ticket.receipt.items.map(l=>l.quantity+" × "+l.name).join(", ")),el("small",date(ticket.at,ticket.local)+" · "+ticket.operator),el("small",ticket.receipt.ticketId,"ticketCode"))
    return row(info,el("b",mad(ticket.cash)),
      button(tr("Voir le ticket"),()=>inspect(ticket)))
  }
  for (let i=0;i<24;i++) {
    const hh=String(i).padStart(2,"0")
    const option=el("option",hh+":00 – "+hh+":59")
    option.value=hh
    get("saleHour").append(option)
  }
  get("saleHour").onchange=()=>{get("details").hidden=true;salesList()}
  function filteredTickets() {
    return filterTickets(tickets,canonicalReference(value("ticketQuery")),value("from"),value("to"))
      .filter(ticket=>!selection || selection.has(ticket.receipt.ticketId))
      .filter(ticket=>!get("saleHour").value || ticket.local.slice(11,13)===get("saleHour").value)
  }
  function salesList() {
    get("resetSelection").hidden=!selection
    list("activeOrders",insights.orders.map(order=>row(el("b","#"+order.number+" · "+order.cashier),
      el("span",date(order.at,order.local)),el("span",order.lines.map(([sku,n])=>n+" × "+(products.find(p=>p.sku===sku)?.name??sku)).join(", ")))),tr("Aucune commande en cours."))
    const found=filteredTickets()
    const total=summarize(found)
    get("export").disabled=!found.length
    get("filtered").textContent=found.length+tr(" tickets · Ventes ")+mad(total.sales)+tr(" · Ventes nettes ")+mad(total.cash)+tr(" · Marge brute ")+mad(total.margin)
    list("salesRows",found.map(ticketRow),tr("Aucun ticket trouvé."))
  }
  for (const id of ["ticketQuery","from","to"]) get(id).oninput=()=>{
    get("details").hidden=true
    salesList()
  }
  get("export").onclick=()=>download(filteredTickets(),document)
  let selection
  get("resetSelection").onclick=()=>{selection=null;salesList()}
  function openHour(from,to,hour){
    selection=null
    get("from").value=from;get("to").value=to;get("saleHour").value=hour
    get("ticketQuery").value=""
    get("details").hidden=true
    show("sales")
    salesList()
    get("saleHour").focus()
  }
  const helpers={el,get,row,button,list,openHour,inspect,go:show,request,refresh,save}
  const inventory=stockroom(helpers)
  const preferences=customize(document,helpers)
  const promotion=offers(helpers)
  const player=replay(helpers)
  const performance=performanceViews(helpers)
  const analyze=insightViews({...helpers,filter(rows){
    selection=new Set(rows.map(r=>r.receipt.ticketId))
    for(const id of ["from","to","saleHour","ticketQuery"]) get(id).value=""
    get("details").hidden=true
    show("sales")
    salesList()
    get("resetSelection").focus?.()
  }})
  function overview() {
    const results=series(tickets,period,report.local.slice(0,10),insights.expenses)
    performance.service(tickets,results,insights,report.local.slice(0,10),report.asOf)
    performance.simulator(products)
    analyze(tickets,results,report,insights)
    promotion(products,results,stock)
    const hourly=results.from===results.to
    get("rangeText").textContent=results.from+(hourly?"":" → "+results.to)+" · Casablanca"
    get("trendTitle").textContent=hourly?tr("Ventes et marge par heure"):tr("Évolution des ventes")
    get("trend").setAttribute("aria-label",get("trendTitle").textContent)
    const alerts=get("attention")
    alerts.replaceChildren()
    if (insights.orders.length) alerts.append(button(tr("Commandes en cours")+" · "+insights.orders.length,()=>show("sales")))
    if (insights.review) alerts.append(button(tr("Écart à examiner"),()=>show("cashReview")))
    if (!products.length) alerts.append(button(tr("Créer le menu"),()=>{show("catalog");editProduct()}))
    if (!staff.some(m=>m.enabled && m.role==="cashier")) alerts.append(button(tr("Ajouter un caissier"),()=>show("team")))
    if (!tickets.length && products.length) alerts.append(el("span",tr("Première vente en attente")))
    const limited=products.filter(p=>p.available && p.stock!==null).sort((a,b)=>a.stock-b.stock)
    const low=limited.filter(p=>p.stock<=5)
    if (low.length) alerts.append(button(tr("Stock faible · ")+low.length,()=>{
      show("catalog");get("query").value="";productList(low)
    }))
    const {ranking,excluded}=rankDishes(results.rows)
    get("ranking").hidden=!results.rows.length
    get("legacyCosts").hidden=!excluded
    get("ranks").replaceChildren(...ranking.map(p=>row(el("b",p.name),el("span",p.quantity+tr(" unités"),"muted"),
      el("b",mad(p.margin),p.margin<0?"danger":""))))
    plots.draw(results)
    const totals=summarize(results.rows)
    const linked=insights.comparisons
    get("portfolio").hidden=!linked.length
    const siteTotals=[{name:get("place").textContent,count:results.rows.length,cash:totals.cash,margin:totals.margin,
      expenses:results.expenses,waste:insights.waste.reduce((n,w)=>w.local.slice(0,10)>=results.from && w.local.slice(0,10)<=results.to?n+w.value:n,0)}]
    const combine=(items,name)=>items.reduce((sum,v)=>({name,count:sum.count+v.count,cash:sum.cash+v.cash,margin:sum.margin+v.margin,
      expenses:sum.expenses+v.expenses,waste:sum.waste+v.waste}),{name,count:0,cash:0,margin:0,expenses:0,waste:0})
    for(const entry of linked) siteTotals.push(combine(entry.days.filter(d=>d.date>=results.from && d.date<=results.to),entry.name))
    siteTotals.push(combine(siteTotals,"Total"))
    get("portfolioRows").replaceChildren(...(linked.length?siteTotals.map(v=>{
      const line=el("div","","siteFigures")
      line.append(el("b",v.name))
      for(const [label,amount] of [[tr("Tickets"),String(v.count)],[tr("Ventes nettes"),mad(v.cash)],
        [tr("Marge brute"),mad(v.margin)],[tr("Marge après dépenses"),mad(v.margin-v.expenses)],[tr("Pertes alimentaires"),mad(v.waste)]]){
        const item=el("div","")
        item.append(el("small",label),el("strong",amount))
        line.append(item)
      }
      return line
    }):[]))
    get("spending").textContent=mad(results.expenses)
    get("afterExpenses").textContent=mad(totals.margin-results.expenses)
    const summary=get("summary")
    summary.replaceChildren()
    for (const [label,n] of [[tr("Ventes nettes"),mad(totals.cash)],[tr("Marge brute"),mad(totals.margin)],
      [tr("Coût d’achat"),mad(totals.cost)],[tr("Tickets"),results.rows.length]]) {
      const card=el("div","")
      const labelNode=el("span",label)
      const icon=get("kpis").content.querySelectorAll("svg")[summary.childElementCount]
      if (icon) labelNode.prepend(icon.cloneNode(true))
      card.append(labelNode,el("strong",n))
      summary.append(card)
    }
    list("recent",results.rows.slice(0,5).map(ticketRow),tr("Vos premiers encaissements apparaîtront ici."))
    list("availability",[...products.filter(p=>!p.available),...limited].slice(0,5).map(p=>
      row(el("span",p.name),el("b",!p.available?tr("En pause"):p.stock?p.stock+tr(" unités"):tr("Rupture"),!p.available || !p.stock?"danger":""))),
      products.length?tr("Tous les plats sont disponibles en illimité."):tr("Votre carte est vide."))
    get("availability").append(button(products.length?tr("Gérer la carte"):tr("Créer un produit"),()=>{
      show("catalog")
      if (!products.length) editProduct()
    }))
    list("audit",report.exceptions.map(e=>row(el("span",date(e.at)+" · "+actions[e.kind]),
      el("span",e.reason),el("b",mad(e.value)))),tr("Aucune opération sensible enregistrée."))
  }
  for (const control of plots.controls) control.onclick=()=>{
    period=control.dataset.period
    get("rangePicker").open=false
    for (const item of plots.controls) item.setAttribute("aria-pressed",String(item===control))
    overview()
  }
  get("customRange").onsubmit=event=>{
    event.preventDefault()
    const from=value("rangeStart"),to=value("rangeEnd")
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from>to || Date.parse(to)-Date.parse(from)>3660*86400000) {
      get("rangeError").textContent=tr("Vérifiez les dates (10 ans maximum).")
      return
    }
    get("rangeError").textContent=""
    period={from,to}
    for (const item of plots.controls) item.setAttribute("aria-pressed","false")
    overview()
  }
  let composing=false
  function parts(){
    return [...get("parts").querySelectorAll("input")].map(node=>({sku:node.dataset.part,quantity:Number(node.value)})).filter(p=>p.quantity>0)
  }
  function quote(){
    if(!composing) return
    const items=parts()
    const total=key=>items.reduce((sum,p)=>sum+p.quantity*products.find(v=>v.sku===p.sku)[key],0)
    const cost=total("cost"),price=tender(value("price")),separate=total("price")
    get("cost").value=(cost/100).toFixed(2)
    get("comboQuote").textContent=items.reduce((n,p)=>n+p.quantity,0)<2?tr("Sélectionnez au moins deux unités."):
      tr("Prix séparés")+" "+mad(separate)+(price<0?"":" · "+tr("Économie")+" "+mad(separate-price)+" · "+tr("Marge brute")+" "+mad(price-cost))
  }
  get("price").oninput=quote
  get("addCombo").onclick=()=>editProduct(undefined,true)
  function editProduct(product,combo=!!product?.parts) {
    get("refill").hidden=true
    get("available").checked=product?.available!==false
    get("reason").required=!!product
    editing=product
    get("product").hidden=false
    get("productTitle").textContent=product?tr("Modifier le produit"):tr("Nouveau produit")
    get("sku").readOnly=!!product
    for (const id of ["sku","category","stock","reason"]) get(id).value=String(product?.[id]??"")
    get("productName").value=product?.name??""
    for (const id of ["price","cost"]) get(id).value=product?(product[id]/100).toFixed(2):""
    composing=combo
    get("comboBuilder").hidden=!combo
    get("stockField").hidden=get("stockHint").hidden=get("unlimited").hidden=combo
    get("cost").readOnly=get("stock").disabled=get("unlimited").disabled=combo
    get("parts").replaceChildren()
    if(combo){
      if(!product){
        get("productTitle").textContent=tr("Nouvelle formule repas")
        get("category").value=tr("Formule repas")
      }
      for(const p of products.filter(item=>!item.parts)){
        const label=el("label",p.name+" · "+mad(p.price))
        const input=el("input","")
        input.type="number";input.min="0";input.max="100"
        input.dataset.part=p.sku
        input.value=String(product?.parts.find(item=>item.sku===p.sku)?.quantity??0)
        input.oninput=quote
        label.append(input)
        get("parts").append(label)
      }
      quote()
    }
    get("productName").focus()
  }
  get("unlimited").onclick=()=>{get("stock").value="";get("stock").focus()}
  get("cancelRefill").onclick=()=>get("refill").hidden=true
  function addStock(product) {
    get("product").hidden=true
    get("refillName").textContent=product.name+" · "+product.stock+tr(" unités")
    get("refill").hidden=false
    get("refillUnits").value=""
    get("refillUnits").focus()
    get("refill").onsubmit=e=>{
      e.preventDefault()
      return save(get("refill").querySelector("button"),"refill",{
        sku:product.sku,quantity:Number(value("refillUnits")),version:product.version,reason:value("refillReason")
      },()=>get("refill").hidden=true)
    }
  }
  function productList(source=products) {
    const found=source.filter(p=>matches([p.sku,p.name,p.category].join(" "),value("query")))
    list("productRows",found.map(p=>row(el("b",p.name),el("span",p.sku+" · "+p.category,"muted"),
      el("span",tr("Achat ")+mad(p.cost)),el("span",tr("Vente ")+mad(p.price)),el("b",!p.available?tr("En pause"):p.parts?tr("Stock des composants"):p.capacity!=null?p.capacity+" "+tr("portions possibles"):p.stock===null?tr("Illimité"):p.stock?p.stock+tr(" unités"):tr("Rupture"),!p.available||p.stock===0||p.capacity===0?"danger":""),
      button(tr("Modifier"),()=>editProduct(p)),
      ...(p.stock===null?[]:[button(tr("Réapprovisionner"),()=>addStock(p))]),
      button(p.available?tr("Mettre en pause"):tr("Remettre en vente"),event=>save(event.currentTarget,"catalog",{
        ...Object.fromEntries(Object.entries(p).filter(([k])=>k!=="capacity")),available:!p.available,reason:p.available?tr("Pause"):tr("Reprise")
      })))),tr("Aucun produit trouvé."))
  }
  function teamList() {
    list("staffRows",staff.map(member=>row(el("b",member.name),el("span",member.email),
      el("span",roles[member.role],"roleTag"),el("span",member.enabled?tr("Actif"):tr("Suspendu")),
      member.current?el("b",tr("Vous")):button(member.enabled?tr("Suspendre"):tr("Réactiver"),event=>
        save(event.currentTarget,"access",{id:member.id,enabled:!member.enabled})))),tr("Aucun compte d’équipe enregistré."))
  }
  let version=0
  function movements() {
    const ticketById=new Map(tickets.map(t=>[t.receipt.ticketId,t]))
    const rows=stock.filter(m=>matches(m.sku+" "+m.name,value("stockQuery"))).map(m=>{
      const line=row(el("b",m.name+" · "+m.sku),el("span",date(m.at,m.local)+" · "+m.operator,"muted"),
        el("span",m.reason==="Vente"?tr("Vente"):m.reason),el("b",(m.delta>0?"+":"")+m.delta+" → "+m.balance+tr(" unités")))
      const ticket=m.ticketId && ticketById.get(m.ticketId)
      if (ticket) line.append(button(tr("Voir le ticket"),()=>inspect(ticket)))
      return line
    })
    list("movements",rows,tr("Aucun mouvement de stock."))
  }
  get("stockQuery").oninput=movements
  let lossDraft,lossProducts=[]
  function wasteForm(){
    const choices=products.filter(p=>!p.parts)
    if(!lossDraft && !get("lostUnits").value){
      const selected=get("lostDish").value
      lossProducts=choices
      get("lostDish").replaceChildren(...choices.map(p=>{
        const option=el("option",p.name+" · "+p.sku)
        option.value=p.sku
        option.selected=p.sku===selected
        return option
      }))
    }
    list("lossHistory",insights.waste.map(w=>row(el("b",w.quantity+" × "+w.name),
      el("span",date(w.at,w.local)+" · "+w.operator+" · "+w.reason),el("strong",mad(w.value)))),tr("Aucune perte enregistrée."))
    lossQuote()
  }
  function lossQuote(){
    const p=lossProducts.find(v=>v.sku===get("lostDish").value)
    const count=Number(value("lostUnits"))
    get("lossCost").textContent=p?tr("Coût de la perte")+" · "+mad(Number.isSafeInteger(count)&&count>0?count*p.cost:0):tr("Votre carte est vide.")
  }
  get("lostDish").onchange=get("lostUnits").oninput=lossQuote
  get("loss").onsubmit=async event=>{
    event.preventDefault()
    const control=get("recordLoss")
    if(control.disabled) return
    const p=lossProducts.find(v=>v.sku===get("lostDish").value)
    if(!p) return
    lossDraft??={id:crypto.randomUUID(),sku:p.sku,version:p.version,quantity:Number(value("lostUnits")),reason:value("lossReason")}
    control.disabled=true
    get("error").textContent=""
    const lock=flag=>{
      for(const id of ["lostDish","lostUnits","lossReason"]) get(id).disabled=flag
    }
    lock(true)
    try {
      await request("waste",lossDraft)
      if(closed) return
      get("lostUnits").value=get("lossReason").value=""
      lossDraft=null
      lock(false)
      await refresh()
    } catch(e){
      if([400,409].includes(e.status)){
        lossDraft=null
        lock(false)
        get("lostUnits").value=""
        await refresh().catch(()=>{})
      }
      if(!closed) get("error").textContent=e.message
    } finally {
      control.disabled=false
      control.textContent=lossDraft?tr("Réessayer"):tr("Enregistrer la perte")
    }
  }
  let lastRevision=""
  async function refresh(poll=false) {
    const current=++version
    const state=await request("revision")
    if (closed || current!==version) return
    if (poll && state.revision===lastRevision && state.local.slice(0,10)===report.local.slice(0,10)) {
      if(state.local!==report.local){
        report.local=state.local
        report.asOf=state.asOf
        const today=state.local.slice(0,10)
        performance.service(tickets,series(tickets,period,today,insights.expenses),insights,today,state.asOf)
      }
      get("fresh").textContent=tr("Mise à jour le ")+date(state.asOf,state.local)
      return
    }
    const data=await Promise.all(["catalog","tickets","staff","stock","report","sessions","plan","insights"].map(path=>request(path)))
    if (closed || current!==version) return
    const [menu,history,members,changes,totals,sessions,plan]=data
    get("planName").textContent=plan.limits?plan.limits.name+" · Version "+plan.revision:tr("Pilote sans limites configurées")
    list("planLimits",[["staff",tr("Membres actifs")],["products",tr("Produits")]].map(([id,label])=>{
      const limit=plan.limits?.[id]
      const count=plan.usage[id]
      return row(el("span",label),el("b",limit===undefined?String(count):count+" / "+limit,count>limit?"danger":""))
    }))
    insights=data[7]
    products=menu
    inventory(products,insights.inventory)
    preferences(insights.settings,products)
    tickets=history
    staff=members
    stock=changes
    report={...totals,local:state.local}
    player.update(tickets,insights,state.local.slice(0,10))
    lastRevision=state.revision
    if (inspecting && !get("details").hidden) {
      const currentTicket=tickets.find(ticket=>ticket.receipt.ticketId===inspecting)
      if (currentTicket) inspect(currentTicket,true)
      else get("details").hidden=true
    }
    overview()
    list("sessions",sessions.map(s=>row(el("span",(s.current?tr("Cette session"):tr("Autre session"))+tr(" · Expire le ")+date(s.expires)),s.current?el("b","Active"):button(tr("Déconnecter"),event=>save(event.currentTarget,"revoke",{id:s.id})))),tr("Aucune session."))
    productList()
    movements()
    wasteForm()
    teamList()
    salesList()
    get("fresh").textContent=tr("Mise à jour le ")+date(report.asOf,report.local)
    if (!get("cashReview").hidden) await loadCash(report.local.slice(0,10))
  }
  get("reload").onclick=()=>refresh().catch(error=>get("error").textContent=error.message)
  async function save(control,path,data,success) {
    if (control.disabled) return
    get("error").textContent=""
    control.disabled=true
    try {
      await request(path,data)
      if (closed) return
      success?.()
      try {await refresh()} catch {get("error").textContent=tr("Enregistré. Actualisez les données.")}
    } catch(error) {if (!closed) get("error").textContent=error.message}
    finally {control.disabled=false}
  }
  get("query").oninput=()=>productList()
  get("addProduct").onclick=()=>editProduct()
  get("cancelProduct").onclick=()=>get("product").hidden=true
  get("product").onsubmit=event=>{
    event.preventDefault()
    if(composing && parts().reduce((n,p)=>n+p.quantity,0)<2){quote();return}
    if (!value("sku")) get("sku").value="M-"+crypto.randomUUID().slice(0,8).toUpperCase()
    return save(get("product").querySelector("button:not([type])"),"catalog",{
      parts:composing?parts():undefined,name:value("productName"),sku:value("sku"),category:value("category"),
      stock:!value("stock")?null:/^\d+$/.test(value("stock"))?Number(value("stock")):-1,available:get("available").checked,
      price:tender(value("price")),cost:tender(value("cost")),reason:value("reason")||(editing?"":tr("Création")),version:editing?.version??0
    },()=>{get("product").hidden=true;get("query").value=""})
  }
  get("rename").onsubmit=event=>{
    event.preventDefault()
    const name=value("newName")
    return save(get("rename").querySelector("button"),"settings",{name},()=>get("place").textContent=name)
  }
  get("staff").onsubmit=event=>{
    event.preventDefault()
    const role=get("staffAdmin").checked?"owner":"cashier"
    const name=value("staffName")
    get("staffResult").textContent=""
    return save(get("staff").querySelector("button"),"staff",{
      role,email:value("staffEmail"),name,password:get("staffPassword").value
    },()=>{
      for (const id of ["staffName","staffEmail","staffPassword"]) get(id).value=""
      get("staffAdmin").checked=false
      get("staffCashier").checked=true
      get("staffResult").textContent=name+tr(" · Accès créé · ")+roles[role]
    })
  }
  return next=>login(null,false,next)
}
if (typeof document!=="undefined") site(document,fetch,{
  poll:true,
  hash:location.hash,
  storage:{
    getItem:key=>localStorage.getItem(key),
    setItem:(key,value)=>localStorage.setItem(key,value),
    removeItem:key=>localStorage.removeItem(key)
  },
  print:new URLSearchParams(location.search).get("kitchen")==="1"?()=>window.print():undefined
})
if (typeof navigator!=="undefined" && navigator.serviceWorker) {
  navigator.serviceWorker.register("/sw.js").catch(()=>console.warn(tr("Installation hors ligne indisponible")))
}
if (typeof location!=="undefined" && /^#(verify|reset)=/.test(location.hash)) history.replaceState(null,"",location.pathname)
