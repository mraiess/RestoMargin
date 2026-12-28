import {drawQR} from "./screens.mjs"
import {tr,locale} from "./language.mjs"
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
  const review=get("actionReview"),lookup=get("lookupResult"),scan=get("scanFile")
  let generation=0
  function invalidate() {
    generation++
    review.hidden=true
    lookup.textContent=""
    get("confirmAction").onclick=null
  }
  function describe(result) {
    return [new Date(result.local+"Z").toLocaleString(locale,{timeZone:"UTC"}),
      ...result.items.map(line=>line.quantity+" × "+line.name),
      "Total "+mad(result.total)+tr(" · Remboursé ")+mad(result.refunded),
      tr("Reste remboursable ")+mad(result.remaining),result.cancelled?tr("Annulé"):""].filter(Boolean).join("\n")
  }
  async function inspect(kind) {
    if (pending) return
    invalidate()
    const run=generation,ticketId=canonicalReference(reference.value)
    if (!ticketId) {lookup.textContent=tr("Référence requise.");return}
    status.textContent=""
    try {
      const result=await request("receipt",{ticketId})
      if (generation!==run || pending || document.body!==body) return
      lookup.textContent=describe(result)
      if (!kind) return
      const value=tender(amount.value),motif=reason.value.trim()
      if (!motif || (kind==="refund" && (value<=0 || value>result.remaining))) {
        status.textContent=tr("Vérifiez le motif et le montant restant.")
        return
      }
      if (kind==="cancel" && result.cancelled) {status.textContent=tr("Ticket déjà annulé.");return}
      get("reviewText").textContent=[ticketId,describe(result),motif].join("\n")
      lookup.textContent=""
      review.hidden=false
      const confirm=get("confirmAction")
      confirm.textContent=kind==="refund"?tr("Rembourser ")+mad(value):tr("Annuler sans rembourser")
      confirm.onclick=()=>{
        if (run!==generation || pending || canonicalReference(reference.value)!==ticketId ||
            reason.value.trim()!==motif || tender(amount.value)!==value) return invalidate()
        invalidate()
        return apply(kind==="refund"?"refund":"cancelTicket",kind)
      }
      confirm.focus()
    } catch(error) {
      if (generation===run) lookup.textContent=error.status===404?tr("Ticket introuvable."):tr("Vérification indisponible.")
    }
  }
  get("findReceipt").onclick=()=>inspect()
  get("dismissAction").onclick=()=>{invalidate();amount.focus()}
  amount.oninput=reason.oninput=()=>{review.hidden=true;generation++}
  scan.onchange=async ()=>{
    const file=scan.files[0]
    if (!file || pending) return
    invalidate()
    const run=generation
    scan.value=""
    try {
      if (file.size>15000000) throw Error()
      const image=await createImageBitmap(file)
      const scale=Math.min(1,1400/Math.max(image.width,image.height))
      const canvas=document.createElement("canvas")
      canvas.width=Math.round(image.width*scale)
      canvas.height=Math.round(image.height*scale)
      const ctx=canvas.getContext("2d")
      ctx.drawImage(image,0,0,canvas.width,canvas.height)
      image.close()
      const data=ctx.getImageData(0,0,canvas.width,canvas.height)
      const code=globalThis.jsQR(data.data,data.width,data.height)?.data
      if (!code || !/^RM(-[2-9A-HJ-NP-Z]{4}){4}$/.test(code)) throw Error()
      if (run===generation && !pending) choose(code)
    } catch {if (run===generation) lookup.textContent=tr("QR illisible. Saisissez la référence.")}
  }
  function customerReceipt(receipt) {
    const button=get("customerReceipt"),dialog=get("receiptDialog")
    button.hidden=false
    button.onclick=()=>{
      get("receiptStore").textContent=get("place").textContent+(receipt.number?" · #"+receipt.number:"")
      get("receiptCode").textContent=receipt.ticketId
      get("receiptLines").textContent=[...receipt.items.map(p=>p.quantity+" × "+p.name+" · "+mad(p.quantity*p.unitPrice)),
        receipt.discount?tr("Remise −")+mad(receipt.discount):"", "Total "+mad(receipt.total),
        tr("Espèces ")+mad(receipt.tender)+tr(" · Rendu ")+mad(receipt.change)].filter(Boolean).join("\n")
      drawQR(get("receiptQR"),receipt.ticketId)
      get("tracking").hidden=!receipt.tracking || !globalThis.qrcode
      if (!get("tracking").hidden) {
        const url=location.origin+"/track?lang="+document.documentElement.lang+"#"+receipt.tracking
        get("trackLink").href=url
        drawQR(get("trackingQR"),url)
        get("localOnly").hidden=!["localhost","127.0.0.1","[::1]"].includes(location.hostname)
      }
      dialog.showModal()
    }
    get("printReceipt").onclick=()=>document.defaultView.print()
    get("closeReceipt").onclick=()=>dialog.close()
  }

  function lock(busy) {
    for (const [id,kind] of Object.entries(controls)) {
      get(id).disabled=busy || (!!pending && pending.action.kind!==kind)
    }
    for (const field of [amount,reason,reference,shortcut,scan,get("findReceipt"),get("drawerReason"),...recent.querySelectorAll("button")]) {
      field.disabled=!!pending
    }
  }
  if (pending) {
    if (pending.action.kind==="openDrawer") {
      get("drawerTools").open=get("drawerLog").open=true
      get("drawerReason").value=pending.action.reason
      get("logStatus").textContent=tr("Opération en attente. Réessayez avec le même bouton.")
    } else panel.open=true
    reference.value=pending.ticketId??""
    if (pending.action.kind!=="openDrawer") reason.value=pending.action.reason
    amount.value=pending.action.value?(pending.action.value/100).toFixed(2):""
    status.textContent=tr("Opération en attente. Réessayez avec le même bouton.")
    lock(false)
  }
  async function apply(id,kind) {
    if (get(id).disabled) return
    const status=kind==="openDrawer"?get("logStatus"):get("actionStatus")
    if (!pending) {
      const ticketId=canonicalReference(reference.value)
      const value=tender(amount.value)
      const action={kind,reason:(kind==="openDrawer"?get("drawerReason"):reason).value.trim()}
      if (!action.reason || (kind!=="openDrawer" && !ticketId) || (kind==="refund" && value<=0)) {
        status.textContent=tr("Vérifiez le motif, la référence et le montant.")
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
        status.textContent=tr("Autre opération en attente. Rechargez la page avant de continuer.")
        return
      }
      storage?.setItem(key,JSON.stringify(pending))
      await request("actions",pending)
      storage?.removeItem(key)
      pending=null
      onChange?.()
      if (kind==="openDrawer") get("drawerReason").value=""
      else {reason.value=amount.value="";invalidate()}
      status.textContent={refund:tr("Remboursement enregistré. Stock inchangé."),
        cancel:tr("Annulation enregistrée. Aucun remboursement automatique."),
        openDrawer:tr("Ouverture consignée. Aucun matériel piloté.")}[kind]
    } catch(error) {
      if ([400,409].includes(error.status)) {
        pending=null
        storage?.removeItem(key)
        status.textContent=tr("Opération refusée. Vérifiez le ticket et le montant restant.")
      } else status.textContent=tr("Résultat incertain. Réessayez avec le même bouton.")
    } finally {lock(false)}
  }
  for (const [id,kind] of Object.entries(controls)) get(id).onclick=()=>pending||kind==="openDrawer"?apply(id,kind):inspect(kind)

  function choose(ticketId) {
    if (pending) return
    if (reference.value!==ticketId) amount.value=reason.value=""
    reference.value=ticketId
    automatic=""
    status.textContent=""
    panel.open=true
    picker.open=false
    inspect()
    amount.focus()
    panel.scrollIntoView?.({block:"nearest"})
  }
  reference.onchange=()=>{reference.value=canonicalReference(reference.value)}
  reference.oninput=()=>{invalidate();automatic="";status.textContent=""}
  shortcut.hidden=false
  shortcut.setAttribute("aria-controls","adjustments")
  return receipt=>{
    customerReceipt(receipt)
    const {ticketId,items,total}=receipt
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
