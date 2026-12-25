import {shiftControls,managerReview} from "./shift.mjs"
import {cashReview} from "./cash.mjs"
import {recoveryControls} from "./recovery.mjs"
import {charts,series} from "./analytics.mjs"
import {day,filterTickets,summarize,download} from "./export.mjs"
import {operations} from "./operations.mjs"
import {mount,mad,tender,ticketReference,serviceLabel,canonicalReference} from "./app.mjs"

const date = value=>new Date(value).toLocaleString("fr-FR",{timeZone:"Africa/Casablanca",dateStyle:"short",timeStyle:"short"})
const roles={superadmin:"Super admin",cashier:"Caissier",owner:"Administrateur"}
const actions = {expense:"Dépense",cancel:"Annulation",refund:"Remboursement",openDrawer:"Ouverture du tiroir",discount:"Remise"}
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
  let products=[],tickets=[],staff=[],stock=[],report
  async function request(path,body) {
    const response = await send("/api/"+path,{
      method:body?"POST":"GET",body:JSON.stringify(body),signal:AbortSignal.timeout(12000),
      headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"}
    })
    if (!response.ok) {
      const errors = {400:"Vérifiez les champs et les montants.",401:"Identifiants invalides ou session expirée.",
        403:"Accès refusé.",409:path==="catalog"?"Référence existante ou stock modifié. Actualisez puis rouvrez le produit.":"Cette adresse est déjà utilisée.",
        422:"Limite de la formule atteinte. Consultez les paramètres du restaurant.",
        429:"Trop de tentatives. Réessayez dans 15 minutes."}
      if (token && [401,403].includes(response.status)) reset()
      throw Object.assign(Error(errors[response.status]??"Service indisponible. Réessayez."),{status:response.status})
    }
    return response.json()
  }
  recoveryControls(document,request,options.hash)
  options.hash=""
  function reset(nextToken) {
    if (closed) return
    closed=true
    plots.destroy()
    clearInterval(timer)
    token=""
    document.body.replaceWith(initial)
    const resume=site(document,send,options)
    if (nextToken) return resume(nextToken)
  }
  let restaurants=[]
  const platformStatus=get("platformStatus")
  async function platformAction(action) {
    platformStatus.textContent=""
    try {await action()} catch(error) {platformStatus.textContent=error.message}
  }
  function editTier(r) {
    const dialog=get("tierDialog")
    get("tierHeading").textContent="Formule · "+r.name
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
        platformStatus.textContent="Formule enregistrée."
        await loadRestaurants()
      } catch(error) {
        get("tierError").textContent=error.status===409?"Formule modifiée. Fermez et actualisez.":error.message
      } finally {save.disabled=false}
    }
    dialog.showModal()
  }
  function renderRestaurants() {
    const active=restaurants.filter(r=>r.enabled)
    const stats=get("platformStats")
    stats.replaceChildren()
    for (const [count,label] of [[restaurants.length,"Restaurants"],[active.length,"En activité"],
      [active.reduce((sum,r)=>sum+r.cashiers,0),"Caissiers actifs"]]) {
      const item=el("div","")
      item.append(el("strong",String(count)),el("span",label))
      stats.append(item)
    }
    const query=value("restaurantSearch")
    const visible=restaurants.filter(r=>matches([r.name,r.manager,r.email].join(" "),query))
    list("restaurantRows",visible.map(r=>{
      const info=el("div","")
      info.append(el("b",r.name),el("small",r.manager+" · "+r.email),
        el("small",(r.plan??"Pilote")+" · Caissiers : "+r.cashiers))
      const manage=button("Gérer",()=>platformAction(async()=>{
        const auth=await request("manage",{tenant:r.tenant})
        if (!closed) await reset(auth.token)
      }))
      manage.disabled=!r.enabled
      const toggle=button(r.enabled?"Suspendre":"Réactiver",()=>platformAction(async()=>{
        if (r.enabled && !document.defaultView.confirm("Suspendre "+r.name+" et déconnecter toute son équipe ?")) return
        toggle.disabled=true
        try {
          await request("restaurant-access",{tenant:r.tenant,enabled:!r.enabled})
          await loadRestaurants()
        } finally {toggle.disabled=false}
      }))
      return row(info,el("span",r.enabled?"Actif":"Suspendu",r.enabled?"roleTag":"danger"),manage,button("Formule",()=>editTier(r)),toggle)
    }),query?"Aucun résultat.":"Créez votre premier restaurant pour commencer.")
  }
  async function loadRestaurants() {
    restaurants=await request("restaurants")
    if (!closed) renderRestaurants()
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
      platformStatus.textContent=restaurant+" · Accès administrateur créé."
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
  let drawer
  function connection(profile) {
    if (closed) return
    drawer?.state(profile.drawerClosed)
    const sync=profile.sync
    get("sync").textContent=!sync?"Caisse locale · MAD":
      (sync.pending?"Synchronisation en attente. ":"")+(sync.at?"Dernière synchronisation · "+date(sync.at):"Aucune synchronisation")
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
      if (!Object.hasOwn(roles,profile.role)) throw Error("Rôle non reconnu.")
      const owner=profile.role==="owner"
      get("returnPlatform").hidden=!profile.platform
      if (profile.role==="superadmin") {
        await loadRestaurants()
        if (closed) return
        get("place").textContent="Plateforme"
        get("accountRole").textContent=roles.superadmin
        get("initials").textContent="SA"
        get("person").textContent=profile.name
        get("welcome").hidden=true
        get("workspace").hidden=get("platform").hidden=false
        if (options.poll) timer=setInterval(()=>loadRestaurants().catch(()=>{platformStatus.textContent="Connexion indisponible."}),30000)
        return
      }
      get("accountRole").textContent=roles[profile.role]
      get("place").textContent=profile.restaurant
      get("newName").value=profile.restaurant
      get("restaurantId").textContent=owner?"Identifiant de synchronisation · "+profile.restaurantId:""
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
        connection(profile)
      }
      get("counter").hidden=owner
      get("management").hidden=!owner
      get("welcome").hidden=true
      get("workspace").hidden=false
      if (options.poll) timer=setInterval(async ()=>{
        try {
          if (owner) await refresh(true)
          else connection(await request("me"))
        } catch {if(!closed) get(owner?"fresh":"sync").textContent="Hors ligne · données à vérifier"}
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
    else get("error").textContent="Ticket indisponible. Actualisez pour réessayer."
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
    if (page==="cashReview") return loadCash(day(report.asOf))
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
    details.replaceChildren(row(el("strong","Ticket"),button("Fermer",()=>details.hidden=true)),
      ticketReference(document,receipt.ticketId),
      el("p",date(at)+" · "+operator,"muted"))
    const prep=receipt.preparation
    if (prep) details.append(el("p",[serviceLabel(prep),prep.without && "Sans "+prep.without,prep.note].filter(Boolean).join(" · ")))
    for (const line of receipt.items) details.append(row(el("span",(prep?.extras.includes(line.sku)?"Supplément · ":"")+line.quantity+" × "+line.name),el("b",mad(line.quantity*line.unitPrice))))
    for (const event of events) details.append(el("p",actions[event.kind]+" · "+event.reason+" · "+mad(event.value)))
    for (const [label,n] of [["Total",receipt.total],["Espèces reçues",receipt.tender],["Rendu",receipt.change],["Ventes nettes",cash],["Coût d’achat",cost],["Marge brute",margin]]) {
      details.append(row(el("span",label),el("strong",mad(n))))
    }
    if (!update) details.scrollIntoView?.({block:"nearest"})
  }
  function ticketRow(ticket) {
    const info=el("div","")
    info.append(el("b",ticket.receipt.items.map(l=>l.quantity+" × "+l.name).join(", ")),el("small",date(ticket.at)+" · "+ticket.operator),el("small",ticket.receipt.ticketId,"ticketCode"))
    return row(info,el("b",mad(ticket.cash)),
      button("Voir le ticket",()=>inspect(ticket)))
  }
  function filteredTickets() {
    return filterTickets(tickets,canonicalReference(value("ticketQuery")),value("from"),value("to"))
  }
  function salesList() {
    const found=filteredTickets()
    const total=summarize(found)
    get("export").disabled=!found.length
    get("filtered").textContent=found.length+" tickets · Ventes "+mad(total.sales)+" · Ventes nettes "+mad(total.cash)+" · Marge brute "+mad(total.margin)
    list("salesRows",found.map(ticketRow),"Aucun ticket trouvé.")
  }
  for (const id of ["ticketQuery","from","to"]) get(id).oninput=()=>{
    get("details").hidden=true
    salesList()
  }
  get("export").onclick=()=>download(filteredTickets(),document)
  function overview() {
    const results=series(tickets,period,report.asOf)
    plots.draw(results)
    const totals=summarize(results.rows)
    const summary=get("summary")
    summary.replaceChildren()
    for (const [label,n] of [["Ventes nettes",mad(totals.cash)],["Marge brute",mad(totals.margin)],
      ["Coût d’achat",mad(totals.cost)],["Tickets",results.rows.length]]) {
      const card=el("div","")
      const labelNode=el("span",label)
      const icon=get("kpis").content.querySelectorAll("svg")[summary.childElementCount]
      if (icon) labelNode.prepend(icon.cloneNode(true))
      card.append(labelNode,el("strong",n))
      summary.append(card)
    }
    list("recent",results.rows.slice(0,5).map(ticketRow),"Vos premiers encaissements apparaîtront ici.")
    if (!staff.some(member=>member.role==="cashier" && member.enabled)) get("recent").append(button("Ajouter un caissier",()=>show("team")))
    list("availability",[...products].sort((a,b)=>a.stock-b.stock).slice(0,5).map(p=>
      row(el("span",p.name),el("b",p.stock?p.stock+" unités":"Rupture",p.stock?"":"danger"))),"Votre carte est vide.")
    get("availability").append(button(products.length?"Gérer la carte":"Créer un produit",()=>{
      show("catalog")
      if (!products.length) editProduct()
    }))
    list("audit",report.exceptions.map(e=>row(el("span",date(e.at)+" · "+actions[e.kind]),
      el("span",e.reason),el("b",mad(e.value)))),"Aucune opération sensible enregistrée.")
  }
  for (const control of plots.controls) control.onclick=()=>{
    period=Number(control.dataset.period)
    for (const item of plots.controls) item.setAttribute("aria-pressed",String(item===control))
    overview()
  }
  function editProduct(product) {
    editing=product
    get("product").hidden=false
    get("productTitle").textContent=product?"Modifier le produit":"Nouveau produit"
    get("sku").readOnly=!!product
    for (const id of ["sku","category","stock","reason"]) get(id).value=String(product?.[id]??"")
    get("productName").value=product?.name??""
    for (const id of ["price","cost"]) get(id).value=product?(product[id]/100).toFixed(2):""
    get(product?"productName":"sku").focus()
  }
  function productList() {
    const found=products.filter(p=>matches([p.sku,p.name,p.category].join(" "),value("query")))
    list("productRows",found.map(p=>row(el("b",p.name),el("span",p.sku+" · "+p.category,"muted"),
      el("span","Achat "+mad(p.cost)),el("span","Vente "+mad(p.price)),el("b",p.stock?p.stock+" unités":"Rupture",p.stock?"":"danger"),
      button("Modifier",()=>editProduct(p)))),"Aucun produit trouvé.")
  }
  function teamList() {
    list("staffRows",staff.map(member=>row(el("b",member.name),el("span",member.email),
      el("span",roles[member.role],"roleTag"),el("span",member.enabled?"Actif":"Suspendu"),
      member.current?el("b","Vous"):button(member.enabled?"Suspendre":"Réactiver",event=>
        save(event.currentTarget,"access",{id:member.id,enabled:!member.enabled})))),"Aucun compte d’équipe enregistré.")
  }
  let version=0
  function movements() {
    const ticketById=new Map(tickets.map(t=>[t.receipt.ticketId,t]))
    const rows=stock.filter(m=>matches(m.sku+" "+m.name,value("stockQuery"))).map(m=>{
      const line=row(el("b",m.name+" · "+m.sku),el("span",date(m.at)+" · "+m.operator,"muted"),
        el("span",m.reason),el("b",(m.delta>0?"+":"")+m.delta+" → "+m.balance+" unités"))
      const ticket=m.ticketId && ticketById.get(m.ticketId)
      if (ticket) line.append(button("Voir le ticket",()=>inspect(ticket)))
      return line
    })
    list("movements",rows,"Aucun mouvement de stock.")
  }
  get("stockQuery").oninput=movements
  let lastRevision=""
  async function refresh(poll=false) {
    const current=++version
    const state=await request("revision")
    if (closed || current!==version) return
    if (poll && state.revision===lastRevision && day(state.asOf)===day(report.asOf)) {
      get("fresh").textContent="Mise à jour le "+date(state.asOf)
      return
    }
    const data=await Promise.all(["catalog","tickets","staff","stock","report","sessions","plan"].map(path=>request(path)))
    if (closed || current!==version) return
    const [menu,history,members,changes,totals,sessions,plan]=data
    get("planName").textContent=plan.limits?plan.limits.name+" · Version "+plan.revision:"Pilote sans limites configurées"
    list("planLimits",[["staff","Membres actifs"],["products","Produits"]].map(([id,label])=>{
      const limit=plan.limits?.[id]
      const count=plan.usage[id]
      return row(el("span",label),el("b",limit===undefined?String(count):count+" / "+limit,count>limit?"danger":""))
    }))
    products=menu
    tickets=history
    staff=members
    stock=changes
    report=totals
    lastRevision=state.revision
    if (inspecting && !get("details").hidden) {
      const currentTicket=tickets.find(ticket=>ticket.receipt.ticketId===inspecting)
      if (currentTicket) inspect(currentTicket,true)
      else get("details").hidden=true
    }
    overview()
    list("sessions",sessions.map(s=>row(el("span",(s.current?"Cette session":"Autre session")+" · Expire le "+date(s.expires)),s.current?el("b","Active"):button("Déconnecter",event=>save(event.currentTarget,"revoke",{id:s.id})))),"Aucune session.")
    productList()
    movements()
    teamList()
    salesList()
    get("fresh").textContent="Mise à jour le "+date(report.asOf)
    if (!get("cashReview").hidden) await loadCash(day(report.asOf))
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
      try {await refresh()} catch {get("error").textContent="Enregistré. Actualisez les données."}
    } catch(error) {if (!closed) get("error").textContent=error.message}
    finally {control.disabled=false}
  }
  get("query").oninput=productList
  get("addProduct").onclick=()=>editProduct()
  get("cancelProduct").onclick=()=>get("product").hidden=true
  get("product").onsubmit=event=>{
    event.preventDefault()
    return save(get("product").querySelector("button"),"catalog",{
      name:value("productName"),sku:value("sku"),category:value("category"),
      stock:/^\d+$/.test(value("stock"))?Number(value("stock")):-1,
      price:tender(value("price")),cost:tender(value("cost")),reason:value("reason"),version:editing?.version??0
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
      get("staffResult").textContent=name+" · Accès créé · "+roles[role]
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
  navigator.serviceWorker.register("/sw.js").catch(()=>console.warn("Installation hors ligne indisponible"))
}
if (typeof location!=="undefined" && /^#(verify|reset)=/.test(location.hash)) history.replaceState(null,"",location.pathname)
