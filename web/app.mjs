import {tr,locale} from "./language.mjs"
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
  copy.textContent=tr("Copier la référence")
  const status=document.createElement("small")
  status.setAttribute("role","status")
  copy.onclick=async ()=>{
    try {
      await document.defaultView.navigator.clipboard.writeText(id)
      status.textContent=tr("Référence copiée")
    } catch {
      if (!group.isConnected) return
      const selection=document.getSelection?.()
      if (selection) {
        const range=document.createRange()
        range.selectNodeContents(code)
        selection.removeAllRanges()
        selection.addRange(range)
      }
      status.textContent=tr("Copie automatique indisponible. Copiez la référence manuellement.")
    }
  }
  group.append(code,copy,status)
  return group
}

export function serviceLabel(preparation) {return preparation.channel==="takeaway"?tr("À emporter"):tr("Sur place")}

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
    const lines=receipt.items.map(item=>(prep?.extras.includes(item.sku)?tr("Supplément · "):"")+item.quantity+" × "+item.name)
    if (prep) lines.unshift(serviceLabel(prep))
    if (prep?.without) lines.push(tr("Sans · ")+prep.without)
    if (prep?.note) lines.push("Note · "+prep.note)
    let attempted = false
    button.textContent = tr("Imprimer le bon cuisine")
    button.onclick = ()=>{
      const heading = attempted ? tr("CUISINE · COPIE") : tr("CUISINE")
      get("slip").replaceChildren(element("strong",heading+(receipt.number?" #"+receipt.number:"")),element("code",receipt.ticketId),
        ...lines.map(line=>element("span",line)))
      attempted = true
      button.textContent = tr("Réimprimer le bon cuisine")
      document.body.classList.add("kitchen")
      try {
        printKitchen()
        get("printStatus").textContent = tr("Vérifiez la sortie papier avant de réimprimer.")
      } catch {
        get("printStatus").textContent = tr("Impression indisponible. Le paiement reste enregistré.")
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
  for (const id of ["dineIn","takeaway"]) get(id).onclick=()=>{setChannel(id);mirror()}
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
  let category="",pinning=false,pins=new Set(),held=[],invalidBasket=false
  const favorites="\0pinned"
  const limited=(item,n)=>item.available===false || (item.stock!==null && n>=item.stock)
  function exceedsStock(extraSku){
    const counts=new Map()
    for(const item of menu) {
      const n=(basket.get(item.sku)??0)+Number(item.sku===extraSku)
      if(!n) continue
      for(const part of item.parts??[{sku:item.sku,quantity:1}]){
        counts.set(part.sku,(counts.get(part.sku)??0)+part.quantity*n)
      }
    }
    return menu.some(p=>p.stock!==null && (counts.get(p.sku)??0)>p.stock)
  }
  function persist(key,data) {
    try {storage?.setItem(recoveryKey+key,JSON.stringify(data));return true}
    catch {get("menuNotice").textContent=tr("Stockage indisponible.");return false}
  }
  let editingOrder=null,holding=false,draftId="",uncertainHold=false,retryDiscard=false
  function clearBill() {
    editingOrder=null
    draftId=""
    basket.clear()
    resetPreparation()
    get("tender").value=get("discount").value=get("discountReason").value=""
    get("discountBox").open=false
  }
  get("reloadOrders").onclick=async ()=>{
    if (pending || holding) return
    const current=held
    try {
      const orders=await request("orders")
      if (current!==held || pending || holding) return
      held=orders
      redrawHeld()
    } catch {get("menuNotice").textContent=tr("Commande indisponible. Actualisez la liste.")}
  }
  function redrawHeld() {
    get("orderCount").textContent=String(held.length)
    get("noOrders").hidden=!!held.length
    get("editingNumber").textContent=editingOrder?"#"+editingOrder.number:""
    get("holdText").textContent=uncertainHold?tr("Réessayer"):editingOrder?tr("Enregistrer la commande"):tr("Mettre en attente")
    get("discard").hidden=!editingOrder || !!pending || uncertainHold
    get("discard").disabled=holding
    const list=get("held")
    list.replaceChildren()
    for (const draft of held) {
      const active=editingOrder?.ticketId===draft.ticketId
      const time=draft.local.slice(11)
      const restore=element("button","#"+draft.number+" · "+time+" · "+(active?tr("En modification"):tr("Reprendre"))+" · "+draft.lines.map(([sku,n])=>n+" × "+(menu.find(p=>p.sku===sku)?.name??sku)).join(", "))
      restore.className="quiet"
      restore.disabled=!!pending || !!basket.size || !!editingOrder || holding
      restore.onclick=()=>{
        if (pending || basket.size) return
        if (draft.lines.some(([sku])=>!menu.some(p=>p.sku===sku))) {
          get("menuNotice").textContent=tr("Article introuvable. Actualisez le menu.")
          return
        }
        editingOrder=draft
        draftId=draft.ticketId
        for (const [sku,n] of draft.lines) basket.set(sku,n)
        resetPreparation(draft.preparation)
        get("discount").value=draft.discount
        get("discountReason").value=draft.reason
        get("discountBox").open=!!draft.discount
        get("tender").value=""
        get("menuNotice").textContent=tr("Ticket repris aux prix actuels. Vérifiez le total.")
        render()
      }
      list.append(restore)
    }
  }
  async function storeDraft(discard=false) {
    if (pending || holding || (!basket.size && !discard && !uncertainHold)) return
    if (uncertainHold) discard=retryDiscard
    else if (discard && (!editingOrder || !document.defaultView.confirm(tr("Abandonner cette commande non payée ?")))) return
    draftId ||= newReference()
    const key={ticketId:draftId,version:editingOrder?.version??0}
    const draft=discard?{...key,discard:true}:{...key,lines:[...basket],discount:get("discount").value.trim(),
      reason:get("discountReason").value.trim(),preparation:{channel,extras:[...extras],
        without:get("without").value.trim(),note:get("orderNote").value.trim()}}
    if (!discard && get("discount").value && tender(draft.discount)<0) {
      get("menuNotice").textContent=tr("Remise à vérifier")
      get("backMenu").click()
      return
    }
    holding=true
    render()
    try {
      const result=await request("orders",draft)
      held=held.filter(item=>item.ticketId!==draftId)
      if (!discard) held.push(result)
      clearBill()
      uncertainHold=false
      get("orderQueue").open=!!held.length
      get("menuNotice").textContent=discard?"":tr("Commande enregistrée.")+" #"+result.number
      get("backMenu").click()
    } catch(error) {
      retryDiscard=discard
      uncertainHold=![400,403,409,413].includes(error.status)
      get("menuNotice").textContent=error.status===409?tr("Commande déjà payée ou modifiée. Actualisez la liste."):tr("Enregistrement impossible. Réessayez.")
      if (error.status===409) {
        try {
          held=await request("orders")
          clearBill()
          get("orderQueue").open=true
        } catch {uncertainHold=true}
      }
      get("backMenu").click()
    } finally {holding=false;render()}
  }
  get("hold").onclick=()=>storeDraft()
  get("discard").onclick=()=>storeDraft(true)
  get("favoriteEdit").onclick=()=>{
    pinning=!pinning
    category=pinning?"":pins.size?favorites:""
    get("favoriteEdit").setAttribute("aria-pressed",String(pinning))
    get("favoriteHelp").hidden=!pinning
    products()
  }
  let refreshingMenu=false
  async function refreshMenu(manual=false) {
    if (!token || pending || refreshingMenu || busy) return
    const previous=menu
    refreshingMenu=true
    try {
      const fresh=await request("menu")
      if (pending || busy || previous!==menu || body!==document.body) return
      if (JSON.stringify(menu)===JSON.stringify(fresh)) {
        if (manual) get("menuNotice").textContent=tr("Menu à jour.")
        return
      }
      const changed=[...basket.keys()].some(sku=>menu.find(p=>p.sku===sku)?.version!==fresh.find(p=>p.sku===sku)?.version)
      menu=fresh
      if (changed) get("tender").value=""
      get("menuNotice").textContent=changed?tr("Menu modifié. Vérifiez la commande et le total."):tr("Menu actualisé.")
      render()
    } catch {if (manual) get("menuNotice").textContent=tr("Menu indisponible. Réessayez.")}
    finally {refreshingMenu=false}
  }
  get("menuReload").onclick=()=>refreshMenu(true)
  function products() {
    const tabs=get("categories")
    tabs.replaceChildren()
    const labels=[...new Set(menu.map(p=>p.category).filter(Boolean))]
    if (pins.size && !pinning) labels.unshift(favorites)
    if (!labels.includes(category)) category=""
    if (labels.length) for (const label of ["",...labels]) {
      const tab=element("button",label===favorites?tr("★ Favoris"):label||tr("Tout"))
      tab.setAttribute("aria-pressed",String(label===category))
      tab.onclick=()=>{category=label;products();tabs.querySelector('[aria-pressed="true"]')?.focus()}
      tabs.append(tab)
    }
    const list = get("products")
    list.replaceChildren()
    const combos=menu.some(p=>p.parts)
    const needle=get("search").value.toLowerCase().trim()
    for (const item of menu) {
      if (category===favorites?!pins.has(item.sku):category && item.category!==category) continue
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
      meta.append(mark,element("small",(pins.has(sku)?"★ ":"")+sku))
      const count=basket.get(sku)??0
      if (count) meta.append(element("i","× "+count))
      const stockText=element("small",item.available===false?tr("Indisponible"):stock===null?"":stock?stock+tr(" en stock"):tr("Rupture"))
      if (limited(item,0)) stockText.className="soldOut"
      const info=element("span","")
      info.className="productInfo"
      info.append(element("strong",name),stockText)
      if(item.parts) info.append(element("small",item.parts.map(p=>p.quantity+" × "+menu.find(d=>d.sku===p.sku)?.name).join(" · ")))
      const priceRow=element("span","")
      priceRow.className="productPrice"
      const plus=element("span","+")
      plus.setAttribute("aria-hidden","true")
      priceRow.append(element("b",mad(price)),plus)
      button.append(meta,info,priceRow)
      button.disabled=!!pending || holding || uncertainHold || (!pinning && (limited(item,count) || (combos && exceedsStock(sku))))
      if (pinning) {
        button.setAttribute("aria-pressed",String(pins.has(sku)))
        plus.textContent=pins.has(sku)?"★":"☆"
      }
      button.dataset.sku=sku
      button.onclick=()=>{
        if (pinning) {
          const next=new Set(pins)
          if (next.has(sku)) next.delete(sku)
          else next.add(sku)
          if (persist(":pins",[...next])) pins=next
        } else basket.set(sku,(basket.get(sku)??0)+1)
        render()
      }
      list.append(button)
    }
    const count=list.childElementCount
    get("productCount").textContent=count+(count===1?tr(" produit"):tr(" produits"))
    if (!count) list.textContent=menu.length?tr("Aucun produit trouvé."):tr("Aucun produit disponible. Contactez un administrateur.")
  }
  get("jumpTicket").onclick=()=>{
    get("caisse").classList.add("ticketOpen")
    get("ticketPanel").focus({preventScroll:true})
    get("ticketPanel").scrollIntoView?.({block:"start"})
  }
  get("backMenu").onclick=()=>{
    get("caisse").classList.remove("ticketOpen")
    get("saleMenu").scrollIntoView?.({block:"start"})
  }
  let subtotal=0
  let offers=false,offerRun=0
  async function recommend(){
    const control=get("upsell"),run=++offerRun
    if(!control) return
    control.hidden=true
    if(!offers || invalidBasket || !basket.size || holding || uncertainHold || pending) return
    try{
      const {sku}=await request("suggest",{lines:[...basket]})
      const item=menu.find(p=>p.sku===sku)
      if(run!==offerRun || !item || pending || holding || basket.has(sku) || limited(item,0) || exceedsStock(sku)) return
      control.textContent=tr("Proposer en supplément")+" · "+item.name+" +"+mad(item.price)
      control.hidden=false
      control.onclick=()=>{
        if(run!==offerRun || pending || holding || uncertainHold || basket.has(sku)) return
        basket.set(sku,1);extras.add(sku);render()
      }
    }catch{ /* An unavailable suggestion never blocks the till. */ }
  }
  function render() {
    const locked=!!pending || holding || uncertainHold
    const active=document.activeElement
    const focused=active?.dataset.sku
    const control=active?.dataset.control
    products()
    const items = get("items")
    items.replaceChildren()
    get("extras").replaceChildren()
    for (const id of ["dineIn","takeaway","orderNote","without"]) get(id).disabled=locked
    let total = 0,units=0
    invalidBasket=exceedsStock() || [...basket].some(([key,n])=>{
      const item=menu.find(p=>p.sku===key)
      return !item || limited(item,n-1)
    })
    for (const {sku,name,price,stock,available} of menu) {
      const count = basket.get(sku)
      if (!count) continue
      const extra=element("input","")
      extra.type="checkbox"
      extra.value=sku
      extra.disabled=locked
      extra.checked=extras.has(sku)
      const label=element("label","")
      label.append(extra,element("span",count+" × "+name))
      get("extras").append(label)
      total += price*count
      units+=count
      const row = element("div","")
      row.className = "row"
      const remove = element("button","−")
      remove.setAttribute("aria-label",tr("Retirer ")+name)
      remove.disabled = locked
      remove.onclick = ()=>{
        if (count===1) {basket.delete(sku);extras.delete(sku)}
        else basket.set(sku,count-1)
        render()
      }
      const add=element("button","+")
      add.setAttribute("aria-label",tr("Ajouter ")+name)
      add.disabled=locked || limited({stock,available},count) || exceedsStock(sku)
      add.onclick=()=>{basket.set(sku,count+1);render()}
      remove.dataset.sku=add.dataset.sku=sku
      remove.dataset.control="remove"
      add.dataset.control="add"
      const quantity=element("div","")
      quantity.className="quantity"
      quantity.append(remove,element("strong",String(count)),add)
      const product=element("span",name)
      const unit=element("small","")
      const mark=()=>{unit.textContent=(extras.has(sku)?tr("Supplément · "):"")+mad(price)+tr(" / unité")}
      extra.onchange=()=>{if (extra.checked) extras.add(sku);else extras.delete(sku);mark();mirror()}
      mark()
      product.append(unit)
      if (limited({stock,available},count-1)) {
        const unavailable=element("small",tr("Quantité indisponible"))
        unavailable.className="danger"
        product.append(unavailable)
      }
      row.append(product,quantity,element("b",mad(count*price)))
      items.append(row)
    }
    if (focused) {
      const buttons=[...body.querySelectorAll("button[data-sku]")].filter(b=>b.dataset.sku===focused && !b.disabled)
      const next=buttons.find(b=>b.dataset.control===control)??buttons.find(b=>!b.dataset.control)
      next?.focus({preventScroll:true})
    }
    if (!basket.size) items.append(get("emptyBasket").content.cloneNode(true))
    get("unitBadge").textContent=units+(units===1?tr(" article"):tr(" articles"))
    get("jumpTicket").hidden=!basket.size && !editingOrder
    if (!basket.size && !editingOrder) get("caisse").classList.remove("ticketOpen")
    get("hold").disabled=(!basket.size && !uncertainHold) || !!pending || holding
    get("favoriteEdit").disabled=get("menuReload").disabled=locked
    redrawHeld()
    subtotal=total
    recommend()
    updatePayment()
  }
  function updatePayment() {
    let total=subtotal
    const discount = get("discount").value ? tender(get("discount").value) : 0
    const invalid = discount<0 || discount>total || (discount>0 && !get("discountReason").value.trim())
    if (!invalid) total-=discount
    get("discount").disabled=get("discountReason").disabled=!!pending || holding || uncertainHold
    const cash = tender(get("tender").value)
    for (const key of get("cashKeys").querySelectorAll("button")) {
      key.disabled = !!pending || holding || uncertainHold || !basket.size || invalid
      key.onclick=()=>{
        get("tender").value=key.id==="exact"?(total/100).toFixed(2):key.textContent
        updatePayment()
      }
    }
    get("jumpTotal").textContent=mad(total)
    get("total").textContent = mad(total)
    get("tender").disabled = !!pending || holding || uncertainHold
    const invalidInput=cash<0 && !!get("tender").value.trim()
    get("changeRow").classList.toggle("short",!!basket.size && (cash<total || invalid || invalidBasket))
    get("changeLabel").textContent=invalidBasket && !pending?tr("Quantité indisponible"):invalid?tr("Remise à vérifier"):invalidInput?tr("Montant invalide"):
      !basket.size || cash>=total?tr("À rendre"):cash<0?tr("À recevoir"):tr("Il manque")
    get("change").textContent = !basket.size||invalidInput||invalid||invalidBasket?"—":mad(Math.abs(Math.max(0,cash)-total))
    for (const key of get("cashKeys").querySelectorAll("button")) {
      key.classList.toggle("chosen",!!basket.size && (key.id==="exact"?cash===total:cash===Number(key.textContent)*100))
    }
    get("pay").disabled = busy || holding || uncertainHold || (!pending && (invalidBasket || invalid || !basket.size || cash<total))
    mirror()
    get("pay").textContent = busy ? tr("En cours…") : pending ? tr("Réessayer ce ticket") : tr("Encaisser")
  }
  get("search").oninput = products
  get("tender").oninput = get("discount").oninput = get("discountReason").oninput = updatePayment
  function dashboard(data) {
    const metrics = get("metrics")
    metrics.replaceChildren()
    for (const [name,value] of [
      [tr("Tickets"),data.tickets],[tr("Ventes après remises"),mad(data.sales)],
      [tr("Remboursements"),mad(data.refunds)],[tr("Ventes nettes"),mad(data.cash)],
      [tr("Coût d’achat"),mad(data.cost)],[tr("Marge brute"),mad(data.grossMargin)]
    ]) {
      const card = element("div",name)
      card.append(element("strong",value))
      metrics.append(card)
    }
    const kinds = {cancel:tr("Annulation"),refund:tr("Remboursement"),openDrawer:tr("Tiroir"),discount:tr("Remise")}
    const events = get("events")
    events.replaceChildren()
    for (const event of data.exceptions) {
      events.append(element("p",[event.at,event.operator,kinds[event.kind],event.ticketId,
        event.value ? mad(event.value) : "",event.reason].filter(Boolean).join(" · ")))
    }
    if (!data.exceptions.length) events.textContent = tr("Aucune opération sensible")
    const updated=data.lastSync?new Date(data.lastSync).toLocaleString(locale,{
      timeZone:"Africa/Casablanca",dateStyle:"short",timeStyle:"medium"
    })+" · Casablanca":tr("En attente")
    get("sync").textContent = (data.catchingUp?tr("Rattrapage en cours · Totaux partiels. "):"")+
      tr("Dernière synchronisation · ")+updated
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
        get("sync").textContent = status.pending ? tr("Synchronisation en attente") : tr("Aucun envoi en attente")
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
        get("message").textContent = tr("Session expirée")
      } else if (owner) get("message").textContent = tr("Hors ligne · dernière copie disponible")
      else get("sync").textContent = tr("État de synchronisation indisponible")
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
        pins=new Set(JSON.parse(storage?.getItem(recoveryKey+":pins")??"[]"))
        held=session.orders??[]
        get("orderQueue").open=!!held.length
        noteSale=setupActions?.(document,request,storage,recoveryKey+":event")
        const saved = storage?.getItem(recoveryKey)
        pending = saved ? JSON.parse(saved) : null
        basket.clear()
        resetPreparation(pending?.preparation)
        get("tender").value = ""
        if (pending) {
          editingOrder=held.find(p=>p.ticketId===pending.ticketId)??null
          if (pending.discount) {
            get("discountBox").open=true
            get("discount").value=(pending.discount.value/100).toFixed(2)
            get("discountReason").value=pending.discount.reason
          }
          for (const line of pending.lines) basket.set(line.sku,line.quantity)
          get("tender").value = (pending.tender/100).toFixed(2)
        }
        get("sync").textContent = session.pending ? tr("Synchronisation en attente") : tr("Aucun envoi en attente")
        render()
      }
      if (get("login")) get("login").hidden = true
      get("caisse").hidden = owner
      get("dashboard").hidden = !owner
      if (get("leaveMonitor")) get("leaveMonitor").hidden=!owner
      get("message").textContent = pending ? tr("Vérifiez le ticket en attente · ")+pending.ticketId : ""
      if (!scheduled) schedule?.(refresh)
      scheduled = true
    } catch (error) {
      if (!get("login")) throw error
      get("message").textContent = tr("Connexion impossible. Vérifiez la clé et le serveur.")
    }
  }
  if (get("login")) get("login").onsubmit = event=>{
    event.preventDefault()
    const key = get("token").value.trim()
    get("token").value = ""
    return connect(key)
  }
  function showPaymentStatus() {
    if (document.body!==body) return
    get("caisse").classList.remove("ticketOpen")
    get("message").scrollIntoView?.({block:"nearest"})
  }
  get("pay").onclick = async ()=>{
    if (get("pay").disabled) return
    get("message").classList.remove("confirmed")
    const order = pending ?? {ticketId:editingOrder?.ticketId??newReference(),orderVersion:editingOrder?.version,lines:Array.from(basket,([sku,quantity])=>({sku,quantity,version:menu.find(p=>p.sku===sku)?.version})),
      preparation:{channel,extras:[...extras],without:get("without").value.trim(),note:get("orderNote").value.trim()},
      tender:tender(get("tender").value)}
    if (!pending && tender(get("discount").value)>0) {
      order.discount={value:tender(get("discount").value),reason:get("discountReason").value.trim()}
    }
    try {
      const saved = storage?.getItem(recoveryKey)
      if (saved && saved!==JSON.stringify(order)) {
        get("message").textContent = tr("Un autre ticket est en attente. Rechargez la page.")
        return showPaymentStatus()
      }
      storage?.setItem(recoveryKey,JSON.stringify(order))
    } catch {
      get("message").textContent = tr("Stockage indisponible. Envoi suspendu.")
      return showPaymentStatus()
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
      get("message").textContent = (receipt.number?"#"+receipt.number+" · ":"")+tr("Encaissé ")+mad(receipt.total)+tr(" · Rendu ")+mad(receipt.change)
      get("sync").textContent = get("login") || get("sync").textContent!==tr("Caisse locale · MAD") ? tr("Synchronisation en attente") : tr("Caisse locale · MAD")
      held=held.filter(item=>item.ticketId!==receipt.ticketId)
      if (!held.length) get("orderQueue").open=false
      paidId=receipt.ticketId;paidUntil=Date.now()+10000
      clearBill()
      try {storage?.removeItem(recoveryKey)}
      catch {get("message").textContent += tr(" · Ticket enregistré. Stockage local indisponible.")}
      // Clear the paid order immediately, even when refreshing the menu is slow.
      render()
      showPaymentStatus()
      pending = null
      try {menu = await request("menu")}
      catch {
        menu = []
        get("message").textContent += tr(" · Rechargez la page pour actualiser la carte.")
      }
    } catch(error) {
      if (error.status===400 || error.status===409) {
        try {storage?.removeItem(recoveryKey)} catch { /* Retry remains idempotent. */ }
        pending = null
        get("message").textContent = tr("Ticket refusé. Vérifiez les quantités et le montant.")
        try {
          menu = await request("menu")
          get("tender").value=""
          get("menuNotice").textContent=tr("Ticket refusé. Vérifiez les quantités et le montant.")
        } catch {get("message").textContent += tr(" Carte indisponible.")}
      } else {
        get("message").textContent = tr("Résultat incertain · ")+pending.ticketId+tr(" · Réessayez sans fermer la page.")
      }
    } finally {busy = false;render()}
    if (receipt && token && document.body===body) {
      get("confirmationRef").replaceChildren(ticketReference(document,receipt.ticketId))
      get("lastReceipt").hidden=false
      noteSale?.(receipt)
      kitchenSlip(receipt)
    }
    showPaymentStatus()
  }
  // Only publish after the cashier explicitly opens or pairs a display.
  let mirrorTimer,mirrorDelay,mirrorVersion=0,lastBill="",paidUntil=0,paidId
  const counterStatus=get("counterStatus")
  function mirror(force=false){
    if(!mirrorTimer || body!==document.body) return
    if(basket.size) paidUntil=0
    const discount=get("discount").value?tender(get("discount").value):0
    const cash=tender(get("tender").value)
    const invalid=invalidBasket || discount<0 || discount>subtotal || (discount>0 && !get("discountReason").value.trim())
    const current=paidUntil>Date.now()?{paid:paidId}:!basket.size || invalid || pending || holding?null:
      {lines:Array.from(basket,([sku,quantity])=>[sku,quantity,menu.find(p=>p.sku===sku)?.version]),channel,extras:[...extras],without:get("without").value.trim(),discount,tender:cash<0?null:cash}
    const raw=JSON.stringify(current)
    if(raw!==lastBill){
      mirrorVersion++;lastBill=raw
      counterStatus.textContent=""
    }else if(!force) return
    const revision=mirrorVersion
    clearTimeout(mirrorDelay)
    mirrorDelay=setTimeout(async()=>{
      try{
        const result=await request("mirror",{revision,basket:current})
        if(revision===mirrorVersion) counterStatus.textContent=result.confirmed?tr("Commande vérifiée par le client"):""
      }catch{
        if(revision===mirrorVersion) counterStatus.textContent=tr("Écran client indisponible")
      }
    },current?120:0)
  }
  get("without").oninput=()=>mirror()
  connect.display=()=>{
    if(!mirrorTimer) mirrorTimer=setInterval(()=>mirror(true),2200)
    mirror(true)
  }
  connect.stopDisplay=()=>{clearInterval(mirrorTimer);clearTimeout(mirrorDelay);mirrorTimer=null}
  connect.suggestions=enabled=>{offers=enabled;recommend()}
  connect.refreshMenu=refreshMenu
  return connect
}
if (typeof document!=="undefined" && document.getElementById("login")) {
  document.getElementById("leaveMonitor").onclick=()=>location.reload()
  if (navigator.serviceWorker) navigator.serviceWorker.register("/sw.js").catch(()=>console.warn(tr("Installation hors ligne indisponible")))
  // Access browser storage lazily so an owner session never needs it.
  mount(document,fetch,callback=>setInterval(callback,5000),{
    getItem:key=>localStorage.getItem(key),
    setItem:(key,value)=>localStorage.setItem(key,value),
    removeItem:key=>localStorage.removeItem(key)
  },new URLSearchParams(location.search).get("kitchen")==="1" ? ()=>window.print() : undefined)
}
