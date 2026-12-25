import {canonicalReference,mad,tender} from "./app.mjs"

export function operations(document,request,storage,key,onChange) {
  const body=document.body
  const get=id=>body.querySelector("#"+id)
  const controls={refund:"refund",cancelTicket:"cancel",drawer:"openDrawer"}
  const reference=get("reference"),reason=get("actionReason"),amount=get("refundAmount")
  const status=get("actionStatus"),panel=get("adjustments"),picker=get("recentPicker")
  const recent=get("recentReferences"),shortcut=get("useReceipt")
  const saved=storage?.getItem(key)
  let pending=saved?JSON.parse(saved):null
  let automatic=""
  function lock(busy) {
    for (const [id,kind] of Object.entries(controls)) {
      get(id).disabled=busy || (!!pending && pending.action.kind!==kind)
    }
    for (const field of [amount,reason,reference,shortcut,...recent.querySelectorAll("button")]) {
      field.disabled=!!pending
    }
  }
  if (pending) {
    panel.open=true
    reference.value=pending.ticketId??""
    reason.value=pending.action.reason
    amount.value=pending.action.value?(pending.action.value/100).toFixed(2):""
    status.textContent="Opération en attente. Réessayez avec le même bouton."
    lock(false)
  }
  async function apply(id,kind) {
    if (get(id).disabled) return
    if (!pending) {
      const ticketId=canonicalReference(reference.value)
      const value=tender(amount.value)
      const action={kind,reason:reason.value.trim()}
      if (!action.reason || (kind!=="openDrawer" && !ticketId) || (kind==="refund" && value<=0)) {
        status.textContent="Vérifiez le motif, la référence et le montant."
        return
      }
      if (kind==="refund") action.value=value
      pending={eventId:crypto.randomUUID(),action}
      if (kind!=="openDrawer") pending.ticketId=ticketId
    }
    lock(true)
    try {
      const prior=storage?.getItem(key)
      if (prior && prior!==JSON.stringify(pending)) {
        pending=null
        status.textContent="Autre opération en attente. Rechargez la page avant de continuer."
        return
      }
      storage?.setItem(key,JSON.stringify(pending))
      await request("actions",pending)
      storage?.removeItem(key)
      pending=null
      onChange?.()
      reason.value=amount.value=""
      status.textContent={refund:"Remboursement enregistré. Stock inchangé.",
        cancel:"Annulation enregistrée. Aucun remboursement automatique.",
        openDrawer:"Ouverture consignée. Aucun matériel piloté."}[kind]
    } catch(error) {
      if ([400,409].includes(error.status)) {
        pending=null
        storage?.removeItem(key)
        status.textContent="Opération refusée. Vérifiez le ticket et le montant restant."
      } else status.textContent="Résultat incertain. Réessayez avec le même bouton."
    } finally {lock(false)}
  }
  for (const [id,kind] of Object.entries(controls)) get(id).onclick=()=>apply(id,kind)

  function choose(ticketId) {
    if (pending) return
    if (reference.value!==ticketId) amount.value=reason.value=""
    reference.value=ticketId
    automatic=""
    status.textContent=""
    panel.open=true
    picker.open=false
    amount.focus()
    panel.scrollIntoView?.({block:"nearest"})
  }
  reference.onchange=()=>{reference.value=canonicalReference(reference.value)}
  reference.oninput=()=>{automatic="";status.textContent=""}
  shortcut.hidden=false
  shortcut.setAttribute("aria-controls","adjustments")
  return ({ticketId,items,total})=>{
    // Never replace the target of a draft or retry. Keep only this tab's last five receipts.
    if (!pending && !panel.open && !reason.value && !amount.value && reference.value===automatic) {
      reference.value=automatic=ticketId
      status.textContent=""
    }
    shortcut.onclick=()=>choose(ticketId)
    const button=document.createElement("button")
    button.type="button"
    button.className="quiet"
    const code=document.createElement("code")
    code.textContent=ticketId
    const first=items[0]
    button.append(first.quantity+" × "+first.name+(items.length>1?" + "+(items.length-1):"")+" · "+mad(total),code)
    button.onclick=()=>choose(ticketId)
    recent.prepend(button)
    if (recent.childElementCount>5) recent.lastElementChild.remove()
    picker.hidden=false
    button.disabled=!!pending
  }
}
