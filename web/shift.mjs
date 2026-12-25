import {mad,tender} from "./app.mjs"

export function shiftControls(document,request,storage,eventKey) {
  const body=document.body,get=id=>body.querySelector("#"+id)
  const panel=get("drawerTools"),status=get("drawerStatus")
  const storageKey=eventKey+":shift",saleKey=eventKey.slice(0,-6)
  const saved=storage?.getItem(storageKey)
  let pending=saved?JSON.parse(saved):null
  let revision,busy=false,sequence=0,closed
  const fields=["expenseReason","expenseValue","blindValue","floatValue"]
  function visibility() {
    // An unresolved close may already be committed. Allow only recovery of an earlier ticket.
    get("caisse").hidden=!!(closed || pending) && !storage?.getItem(saleKey)
  }
  function lock() {
    if (closed!==undefined) visibility()
    for (const node of panel.querySelectorAll("input,button")) node.disabled=busy || !!pending
    get("drawerRetry").hidden=!pending
    get("drawerRetry").disabled=busy
  }
  function state(isClosed) {
    if (closed===isClosed) return visibility()
    closed=isClosed
    visibility()
    get("drawerLabel").textContent=closed?"Caisse fermée":"Ouverture, dépenses et clôture"
    if (closed || pending) panel.open=true
  }
  async function refresh(message="") {
    if (!panel.open || pending || busy) return
    const run=++sequence
    try {
      const result=await request("shift")
      if (run!==sequence) return
      if (revision!==result.revision && get("blindValue").value) {
        get("blindValue").value=""
        get("confirmClose").checked=false
        message="La caisse a changé. Recomptez les espèces."
      }
      revision=result.revision
      state(result.state==="closed")
      get("drawerForms").hidden=result.state!=="open"
      get("floatForm").hidden=result.state==="open"
      status.textContent=message || (result.state==="new"?"Sans ouverture manuelle, le premier encaissement ouvre le service à 0 MAD.":"")
    } catch {status.textContent="Service indisponible. Actualisez avant de continuer."}
  }
  async function post(kind,field) {
    if (busy) return
    if (!pending) {
      const value=tender(get(field).value),reason=get("expenseReason").value.trim()
      if (value<0 || kind==="expense" && (!value || !reason)) {
        status.textContent="Vérifiez le montant et le motif."
        return
      }
      if (kind==="close" && (!get("confirmClose").checked || storage?.getItem(saleKey) ||
          storage?.getItem(eventKey) || !get("jumpTicket").hidden)) {
        status.textContent="Terminez le ticket et les opérations en attente avant la clôture."
        return
      }
      pending={kind,value,revision,id:crypto.randomUUID(),...(kind==="expense"?{reason}:{})}
    }
    busy=true
    sequence++
    lock()
    let message=""
    try {
      const other=storage?.getItem(storageKey)
      if (other && other!==JSON.stringify(pending)) {
        pending=JSON.parse(other)
        status.textContent="Une opération est déjà en attente."
        return
      }
      storage?.setItem(storageKey,JSON.stringify(pending))
      await request("shift",pending)
      if (pending.kind!=="expense") state(pending.kind==="close")
      storage?.removeItem(storageKey)
      message={open:"Service ouvert.",expense:"Dépense enregistrée.",close:"Comptage enregistré. Caisse fermée."}[pending.kind]
      pending=null
      for (const id of fields) get(id).value=""
      get("confirmClose").checked=false
    } catch(error) {
      if ([400,409].includes(error.status)) {
        storage?.removeItem(storageKey)
        pending=null
        message=error.status===409?"Service modifié ou clôture à faire valider. Vérifiez avec l’administrateur.":"Vérifiez la saisie."
      } else status.textContent="Résultat incertain. Réessayez la même opération."
    } finally {busy=false;lock()}
    await refresh(message)
  }
  for (const [form,kind,field] of [["floatForm","open","floatValue"],["expenseForm","expense","expenseValue"],["closeForm","close","blindValue"]]) {
    get(form).onsubmit=event=>{event.preventDefault();return post(kind,field)}
  }
  panel.ontoggle=()=>refresh()
  get("drawerReload").onclick=()=>refresh()
  get("drawerRetry").onclick=()=>post()
  if (pending) status.textContent="Opération de caisse en attente. Réessayez avant de continuer."
  lock()
  return {state,refresh}
}

export function managerReview(document,request,{el,row,date}) {
  const root=document.getElementById("serviceReview")
  const get=id=>root.querySelector("#"+id),status=get("reviewStatus"),reason=get("reviewReason")
  const kinds={expense:"Dépense",open:"Ouverture",close:"Clôture",review:"Écart examiné"}
  let revision,pending,busy=false,sequence=0
  async function load() {
    if (busy || pending) return
    const run=++sequence
    try {
      const result=await request("shift")
      if (run!==sequence) return
      if (revision!==result.revision) reason.value=""
      revision=result.revision
      const review=result.state==="review"
      get("serviceState").textContent={open:"En cours",new:"À ouvrir",review:"Écart à examiner",closed:"Fermé"}[result.state]
      get("serviceState").classList.toggle("danger",review)
      get("varianceForm").hidden=!review
      if (review) get("serviceLog").open=true
      const history=result.history.map(entry=>{
        const info=el("div","")
        info.append(el("b",kinds[entry.kind]+" · "+entry.operator),el("small",date(entry.at)))
        if (entry.reason) info.append(el("small",entry.reason))
        if (entry.kind==="close") {
          info.append(el("small","Fond "+mad(entry.opening)+" · Dépenses "+mad(entry.expenses)),
            el("small","Attendu "+mad(entry.expected)+" · Compté "+mad(entry.value)))
          return row(info,el("b","Écart "+mad(entry.difference),entry.difference?"danger":""))
        }
        return row(info,el("b",entry.kind==="review"?"Validé":mad(entry.value)))
      })
      get("serviceHistory").replaceChildren(...(history.length?history:[el("p","Aucun service enregistré.")]))
    } catch {status.textContent="Historique indisponible. Actualisez pour réessayer."}
  }
  get("varianceForm").onsubmit=async event=>{
    event.preventDefault()
    if (busy || !reason.value.trim()) return
    pending??={revision,id:crypto.randomUUID(),kind:"review",reason:reason.value.trim()}
    busy=true
    sequence++
    const button=get("approveService")
    button.disabled=true
    try {
      await request("shift",pending)
      pending=null
      status.textContent="Clôture validée. Vous pouvez ouvrir le prochain service."
    } catch(error) {
      if ([400,409].includes(error.status)) {
        pending=null
        status.textContent="Vérifiez le service et le motif."
      } else status.textContent="Résultat incertain. Réessayez la validation."
    } finally {
      busy=false
      button.disabled=false
      reason.disabled=!!pending
      await load()
    }
  }
  return load
}
