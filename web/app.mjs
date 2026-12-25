export const mad = cents=>(cents/100).toFixed(2)+" MAD"
export function tender(value) {
  const parts = /^(\d{1,12})(?:[.,](\d{1,2}))?$/.exec(value.trim())
  return parts ? Number(parts[1])*100+Number((parts[2]??"").padEnd(2,"0")) : -1
}

// Four printed groups, 80 random bits. Exclude 0, 1, I and O.
const alphabet="23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
function newReference() {
  const random=crypto.getRandomValues(new Uint8Array(16))
  let id="RM"
  for (let i=0;i<random.length;i++) id+=(i%4===0?"-":"")+alphabet[random[i]&31]
  return id
}

export function canonicalReference(value) {
  const raw=value.trim()
  const compact=raw.toUpperCase().replace(/[ -]/g,"")
  if (!/^RM[2-9A-HJ-NP-Z]{16}$/.test(compact)) return raw
  return "RM-"+compact.slice(2).match(/.{4}/g).join("-")
}

// Copy just the canonical ID. If clipboard access is unavailable, leave it selected.
export function ticketReference(document,id) {
  const group=document.createElement("div")
  group.className="ticketRef"
  const code=document.createElement("code")
  code.textContent=id
  const copy=document.createElement("button")
  copy.type="button"
  copy.className="quiet copyRef"
  copy.textContent="Copier la référence"
  const status=document.createElement("small")
  status.setAttribute("role","status")
  copy.onclick=async ()=>{
    try {
      await document.defaultView.navigator.clipboard.writeText(id)
      status.textContent="Référence copiée"
    } catch {
      if (!group.isConnected) return
      const selection=document.getSelection?.()
      if (selection) {
        const range=document.createRange()
        range.selectNodeContents(code)
        selection.removeAllRanges()
        selection.addRange(range)
      }
      status.textContent="Copie automatique indisponible. Copiez la référence manuellement."
    }
  }
  group.append(code,copy,status)
  return group
}

export function serviceLabel(preparation) {return preparation.channel==="takeaway"?"À emporter":"Sur place"}

export function mount(document,send,schedule,storage,printKitchen,setupActions) {
  // An in-flight checkout must only update the screen that initiated it.
  const body=document.body
  const get = id=>body.querySelector("#"+id)
  const element = (tag,label)=>{
    const el = document.createElement(tag)
    el.textContent = label
    return el
  }
  function kitchenSlip(receipt) {
    const button = get("print")
    button.hidden = !receipt || !printKitchen
    button.onclick = null
    get("printStatus").textContent = ""
    if (button.hidden) return
    const prep=receipt.preparation
    const lines=receipt.items.map(item=>(prep?.extras.includes(item.sku)?"Supplément · ":"")+item.quantity+" × "+item.name)
    if (prep) lines.unshift(serviceLabel(prep))
    if (prep?.without) lines.push("Sans · "+prep.without)
    if (prep?.note) lines.push("Note · "+prep.note)
    let attempted = false
    button.textContent = "Imprimer le bon cuisine"
    button.onclick = ()=>{
      const heading = attempted ? "CUISINE · COPIE" : "CUISINE"
      get("slip").replaceChildren(element("strong",heading),element("code",receipt.ticketId),
        ...lines.map(line=>element("span",line)))
      attempted = true
      button.textContent = "Réimprimer le bon cuisine"
      document.body.classList.add("kitchen")
      try {
        printKitchen()
        get("printStatus").textContent = "Vérifiez la sortie papier avant de réimprimer."
      } catch {
        get("printStatus").textContent = "Impression indisponible. Le paiement reste enregistré."
      } finally {
        document.body.classList.remove("kitchen")
        get("slip").textContent = ""
      }
    }
  }
  const basket = new Map()
  let channel="dineIn"
  const extras=new Set()
  function setChannel(value) {
    channel=value
    for (const id of ["dineIn","takeaway"]) get(id).setAttribute("aria-pressed",String(channel===id))
  }
  function resetPreparation(prep) {
    setChannel(prep?.channel??"dineIn")
    get("orderNote").value=prep?.note??""
    get("without").value=prep?.without??""
    extras.clear()
    for (const sku of prep?.extras??[]) extras.add(sku)
    get("instructions").open=!!(prep?.without || prep?.note || extras.size)
  }
  for (const id of ["dineIn","takeaway"]) get(id).onclick=()=>setChannel(id)
  let token, pending, recoveryKey, noteSale, menu = [], busy = false, scheduled = false
  const request = async (path,body)=>{
    const response = await send("/api/"+path,{
      signal:AbortSignal.timeout(10000),
      headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
      method:body?"POST":"GET",body:JSON.stringify(body)
    })
    const data = await response.json()
    if (!response.ok) throw Object.assign(Error(data.error),{status:response.status})
    return data
  }
  const icons=get("productIcons").content.querySelectorAll("svg")
  const kinds=[/boisson|jus|café/i,/burger|sandwich|panini|tacos/i,/pizza/i,/salade|accompagnement/i,/dessert|glace/i]
  const dishes=get("dishArt").content
  const art=[
    [/^frites?\b/i,"fries"],[/^eau( |$)/i,"water"],[/^jus d[’' ]orange/i,"juice"],
    [/^burger\b/i,"burger"],[/^panini\b/i,"panini"],[/^tacos?\b/i,"tacos"]
  ]
  let category=""
  function products() {
    const tabs=get("categories")
    tabs.replaceChildren()
    const labels=[...new Set(menu.map(p=>p.category).filter(Boolean))]
    if (!labels.includes(category)) category=""
    if (labels.length) for (const label of ["",...labels]) {
      const tab=element("button",label||"Tout")
      tab.setAttribute("aria-pressed",String(label===category))
      tab.onclick=()=>{category=label;products();tabs.querySelector('[aria-pressed="true"]')?.focus()}
      tabs.append(tab)
    }
    const list = get("products")
    list.replaceChildren()
    const needle=get("search").value.toLowerCase().trim()
    for (const item of menu) {
      if (category && item.category!==category) continue
      const {sku,name,stock,price} = item
      if (!(name+" "+sku).toLowerCase().includes(needle)) continue
      const button=element("button","")
      const kind=kinds.findIndex(pattern=>pattern.test(item.category??""))+1
      const mark=element("span","")
      const dish=art.find(([pattern])=>pattern.test(name))?.[1]
      const icon=dish?dishes.querySelector('[data-dish="'+dish+'"]'):icons[kind]
      mark.setAttribute("aria-hidden","true")
      mark.className="productMark "+(dish??"kind"+kind)
      if (icon) mark.append(icon.cloneNode(true))
      const meta=element("span","")
      meta.className="productMeta"
      meta.append(mark,element("small",sku))
      const count=basket.get(sku)??0
      if (count) meta.append(element("i","× "+count))
      const stockText=element("small",stock?stock+" en stock":"Rupture")
      if (!stock) stockText.className="soldOut"
      const info=element("span","")
      info.className="productInfo"
      info.append(element("strong",name),stockText)
      const priceRow=element("span","")
      priceRow.className="productPrice"
      const plus=element("span","+")
      plus.setAttribute("aria-hidden","true")
      priceRow.append(element("b",mad(price)),plus)
      button.append(meta,info,priceRow)
      button.disabled=!!pending || count>=stock
      button.dataset.sku=sku
      button.onclick=()=>{basket.set(sku,count+1);render()}
      list.append(button)
    }
    const count=list.childElementCount
    get("productCount").textContent=count+(count===1?" produit":" produits")
    if (!count) list.textContent=menu.length?"Aucun produit trouvé.":"Aucun produit disponible. Contactez un administrateur."
  }
  get("jumpTicket").onclick=()=>{
    get("ticketPanel").focus({preventScroll:true})
    get("ticketPanel").scrollIntoView?.({block:"start"})
  }
  let subtotal=0
  function render() {
    const active=document.activeElement
    const focused=active?.dataset.sku
    const control=active?.dataset.control
    products()
    const items = get("items")
    items.replaceChildren()
    get("extras").replaceChildren()
    for (const id of ["dineIn","takeaway","orderNote","without"]) get(id).disabled=!!pending
    let total = 0,units=0
    for (const {sku,name,price,stock} of menu) {
      const count = basket.get(sku)
      if (!count) continue
      const extra=element("input","")
      extra.type="checkbox"
      extra.value=sku
      extra.disabled=!!pending
      extra.checked=extras.has(sku)
      const label=element("label","")
      label.append(extra,element("span",count+" × "+name))
      get("extras").append(label)
      total += price*count
      units+=count
      const row = element("div","")
      row.className = "row"
      const remove = element("button","−")
      remove.setAttribute("aria-label","Retirer "+name)
      remove.disabled = !!pending
      remove.onclick = ()=>{
        if (count===1) {basket.delete(sku);extras.delete(sku)}
        else basket.set(sku,count-1)
        render()
      }
      const add=element("button","+")
      add.setAttribute("aria-label","Ajouter "+name)
      add.disabled=!!pending || count>=stock
      add.onclick=()=>{basket.set(sku,count+1);render()}
      remove.dataset.sku=add.dataset.sku=sku
      remove.dataset.control="remove"
      add.dataset.control="add"
      const quantity=element("div","")
      quantity.className="quantity"
      quantity.append(remove,element("strong",String(count)),add)
      const product=element("span",name)
      const unit=element("small","")
      const mark=()=>{unit.textContent=(extras.has(sku)?"Supplément · ":"")+mad(price)+" / unité"}
      extra.onchange=()=>{if (extra.checked) extras.add(sku);else extras.delete(sku);mark()}
      mark()
      product.append(unit)
      row.append(product,quantity,element("b",mad(count*price)))
      items.append(row)
    }
    if (focused) {
      const buttons=[...body.querySelectorAll("button[data-sku]")].filter(b=>b.dataset.sku===focused && !b.disabled)
      const next=buttons.find(b=>b.dataset.control===control)??buttons.find(b=>!b.dataset.control)
      next?.focus({preventScroll:true})
    }
    if (!basket.size) items.append(get("emptyBasket").content.cloneNode(true))
    get("unitBadge").textContent=units+(units===1?" article":" articles")
    get("jumpTicket").hidden=!basket.size
    subtotal=total
    updatePayment()
  }
  function updatePayment() {
    let total=subtotal
    const discount = get("discount").value ? tender(get("discount").value) : 0
    const invalid = discount<0 || discount>total || (discount>0 && !get("discountReason").value.trim())
    if (!invalid) total-=discount
    get("discount").disabled=get("discountReason").disabled=!!pending
    const cash = tender(get("tender").value)
    for (const key of get("cashKeys").querySelectorAll("button")) {
      key.disabled = !!pending || !basket.size || invalid
      key.onclick=()=>{
        get("tender").value=key.id==="exact"?(total/100).toFixed(2):key.textContent
        updatePayment()
      }
    }
    get("jumpTotal").textContent=mad(total)
    get("total").textContent = mad(total)
    get("tender").disabled = !!pending
    get("change").textContent = cash>=total ? mad(cash-total) : "—"
    get("pay").disabled = busy || (!pending && (invalid || !basket.size || cash<total))
    get("pay").textContent = busy ? "En cours…" : pending ? "Réessayer ce ticket" : "Encaisser"
  }
  get("search").oninput = products
  get("tender").oninput = get("discount").oninput = get("discountReason").oninput = updatePayment
  function dashboard(data) {
    const metrics = get("metrics")
    metrics.replaceChildren()
    for (const [name,value] of [
      ["Tickets",data.tickets],["Ventes après remises",mad(data.sales)],
      ["Remboursements",mad(data.refunds)],["Ventes nettes",mad(data.cash)],
      ["Coût d’achat",mad(data.cost)],["Marge brute",mad(data.grossMargin)]
    ]) {
      const card = element("div",name)
      card.append(element("strong",value))
      metrics.append(card)
    }
    const kinds = {cancel:"Annulation",refund:"Remboursement",openDrawer:"Tiroir",discount:"Remise"}
    const events = get("events")
    events.replaceChildren()
    for (const event of data.exceptions) {
      events.append(element("p",[event.at,event.operator,kinds[event.kind],event.ticketId,
        event.value ? mad(event.value) : "",event.reason].filter(Boolean).join(" · ")))
    }
    if (!data.exceptions.length) events.textContent = "Aucune opération sensible"
    const updated=data.lastSync?new Date(data.lastSync).toLocaleString("fr-FR",{
      timeZone:"Africa/Casablanca",dateStyle:"short",timeStyle:"medium"
    })+" · Casablanca":"En attente"
    get("sync").textContent = (data.catchingUp?"Rattrapage en cours · Totaux partiels. ":"")+
      "Dernière synchronisation · "+updated
  }

  let owner = false, refreshing = false
  async function refresh() {
    if (!token || refreshing) return
    refreshing = true
    try {
      if (owner) {
        dashboard(await request("report"))
        get("message").textContent = ""
      } else {
        const status = await request("session")
        get("sync").textContent = status.pending ? "Synchronisation en attente" : "Aucun envoi en attente"
      }
    } catch (error) {
      if ([401,403].includes(error.status)) {
        token = ""
        kitchenSlip()
        get("lastReceipt").hidden=true
        get("confirmationRef").replaceChildren()
        for (const id of ["metrics","events","sync"]) get(id).replaceChildren()
        get("leaveMonitor").hidden = get("dashboard").hidden = get("caisse").hidden = true
        get("login").hidden = false
        get("message").textContent = "Session expirée"
      } else if (owner) get("message").textContent = "Hors ligne · dernière copie disponible"
      else get("sync").textContent = "État de synchronisation indisponible"
    } finally {refreshing=false}
  }
  async function connect(key) {
    token = key
    try {
      const session = await request("session")
      owner = session.role==="owner"
      if (owner) dashboard(await request("report"))
      else {
        menu = await request("menu")
        recoveryKey = "rm:pending:"+session.recoveryKey
        noteSale=setupActions?.(document,request,storage,recoveryKey+":event")
        const saved = storage?.getItem(recoveryKey)
        pending = saved ? JSON.parse(saved) : null
        basket.clear()
        resetPreparation(pending?.preparation)
        get("tender").value = ""
        if (pending) {
          if (pending.discount) {
            get("discountBox").open=true
            get("discount").value=(pending.discount.value/100).toFixed(2)
            get("discountReason").value=pending.discount.reason
          }
          for (const line of pending.lines) basket.set(line.sku,line.quantity)
          get("tender").value = (pending.tender/100).toFixed(2)
        }
        get("sync").textContent = session.pending ? "Synchronisation en attente" : "Aucun envoi en attente"
        render()
      }
      if (get("login")) get("login").hidden = true
      get("caisse").hidden = owner
      get("dashboard").hidden = !owner
      if (get("leaveMonitor")) get("leaveMonitor").hidden=!owner
      get("message").textContent = pending ? "Vérifiez le ticket en attente · "+pending.ticketId : ""
      if (!scheduled) schedule?.(refresh)
      scheduled = true
    } catch (error) {
      if (!get("login")) throw error
      get("message").textContent = "Connexion impossible. Vérifiez la clé et le serveur."
    }
  }
  if (get("login")) get("login").onsubmit = event=>{
    event.preventDefault()
    const key = get("token").value.trim()
    get("token").value = ""
    return connect(key)
  }
  get("pay").onclick = async ()=>{
    if (get("pay").disabled) return
    get("message").classList.remove("confirmed")
    const order = pending ?? {ticketId:newReference(),lines:Array.from(basket,([sku,quantity])=>({sku,quantity,version:menu.find(p=>p.sku===sku)?.version})),
      preparation:{channel,extras:[...extras],without:get("without").value.trim(),note:get("orderNote").value.trim()},
      tender:tender(get("tender").value)}
    if (!pending && tender(get("discount").value)>0) {
      order.discount={value:tender(get("discount").value),reason:get("discountReason").value.trim()}
    }
    try {
      const saved = storage?.getItem(recoveryKey)
      if (saved && saved!==JSON.stringify(order)) {
        get("message").textContent = "Un autre ticket est en attente. Rechargez la page."
        return
      }
      storage?.setItem(recoveryKey,JSON.stringify(order))
    } catch {
      get("message").textContent = "Stockage indisponible. Envoi suspendu."
      return
    }
    kitchenSlip()
    pending = order
    busy = true
    render()
    let receipt
    try {
      receipt = await request("checkout",pending)
      get("discount").value=get("discountReason").value=""
      get("discountBox").open=false
      get("message").classList.add("confirmed")
      get("message").textContent = "Encaissé "+mad(receipt.total)+" · Rendu "+mad(receipt.change)
      get("sync").textContent = get("login") || get("sync").textContent!=="Caisse locale · MAD" ? "Synchronisation en attente" : "Caisse locale · MAD"
      pending = null
      basket.clear()
      resetPreparation()
      get("tender").value = ""
      try {storage?.removeItem(recoveryKey)}
      catch {get("message").textContent += " · Ticket enregistré. Stockage local indisponible."}
      try {menu = await request("menu")}
      catch {
        menu = []
        get("message").textContent += " · Rechargez la page pour actualiser la carte."
      }
    } catch(error) {
      if (error.status===400 || error.status===409) {
        try {storage?.removeItem(recoveryKey)} catch { /* Retry remains idempotent. */ }
        pending = null
        get("message").textContent = "Ticket refusé. Vérifiez le stock et le montant."
        try {
          menu = await request("menu")
          basket.clear()
          resetPreparation()
        } catch {get("message").textContent += " Carte indisponible."}
      } else {
        get("message").textContent = "Résultat incertain · "+pending.ticketId+" · Réessayez sans fermer la page."
      }
    } finally {busy = false;render()}
    if (receipt && token && document.body===body) {
      get("confirmationRef").replaceChildren(ticketReference(document,receipt.ticketId))
      get("lastReceipt").hidden=false
      noteSale?.(receipt)
      kitchenSlip(receipt)
    }
    if (document.body===body) get("message").scrollIntoView?.({block:"nearest"})
  }
  return connect
}
if (typeof document!=="undefined" && document.getElementById("login")) {
  document.getElementById("leaveMonitor").onclick=()=>location.reload()
  if (navigator.serviceWorker) navigator.serviceWorker.register("/sw.js").catch(()=>console.warn("Installation hors ligne indisponible"))
  // Access browser storage lazily so an owner session never needs it.
  mount(document,fetch,callback=>setInterval(callback,5000),{
    getItem:key=>localStorage.getItem(key),
    setItem:(key,value)=>localStorage.setItem(key,value),
    removeItem:key=>localStorage.removeItem(key)
  },new URLSearchParams(location.search).get("kitchen")==="1" ? ()=>window.print() : undefined)
}
