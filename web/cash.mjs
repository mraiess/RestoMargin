import {tr} from "./language.mjs"
import {mad,tender} from "./app.mjs"

const signed=n=>(n>0?"+":"")+mad(n)
const gap=n=>n===0?tr("Équilibré"):(n<0?tr("Manque "):tr("Excédent "))+signed(n)

export function cashReview(document,request,openTicket,{date,actions,el,row,button}) {
  // Bind to this session's section so a late response cannot fill another user's page.
  const root=document.getElementById("cashReview")
  const get=id=>root.querySelector("#"+id)
  const picker=get("cashDate"),status=get("cashStatus"),body=get("cashBody")
  const opening=get("opening"),counted=get("counted"),note=get("countNote")
  const save=get("saveCount"),error=get("countError")
  let current,pending,busy=false,loading=false,version=0
  function calculate() {
    const start=tender(opening.value),end=tender(counted.value)
    const expected=start>=0 && current?start+current.net:NaN
    const difference=end>=0?end-expected:NaN
    const valid=Number.isSafeInteger(difference) && Number.isSafeInteger(expected)
    get("expected").textContent=Number.isSafeInteger(expected)?mad(expected):"—"
    get("difference").textContent=valid?gap(difference):"—"
    get("difference").classList.toggle("danger",valid && difference!==0)
    note.required=valid && difference!==0
    error.textContent=(opening.value && start<0 || counted.value && end<0)?
      tr("Saisissez un montant positif ou nul avec deux décimales au maximum."):
      valid && difference && !note.value.trim()?tr("Ajoutez une note pour expliquer l’écart."):""
    for (const field of [picker,opening,counted,note]) field.disabled=!!pending
    save.disabled=busy || loading || !valid || !!error.textContent || current?.date!==picker.value
    save.textContent=busy?tr("Enregistrement…"):pending?tr("Réessayer"):tr("Enregistrer le contrôle")
  }
  for (const field of [opening,counted,note]) field.oninput=calculate

  function render({sales,refunds,expenses,net,entries,checks}) {
    get("cashSales").textContent=mad(sales)
    get("cashRefunds").textContent=mad(refunds)
    get("cashExpenses").textContent=mad(expenses)
    get("cashNet").textContent=signed(net)
    const history=checks.map(check=>{
      const info=el("div","")
      info.append(el("b",date(check.at,check.local)+" · "+check.operator))
      const figures=el("small","","countFigures")
      for (const [label,value] of [[tr("Fond"),check.opening],[tr("Attendu"),check.expected],[tr("Compté"),check.counted]]) {
        const figure=el("span",label)
        figure.append(el("b",mad(value)))
        figures.append(figure)
      }
      info.append(figures)
      if (check.note) info.append(el("small",check.note))
      info.append(el("strong",gap(check.difference),check.difference?"danger":""))
      return row(info)
    })
    get("countHistory").replaceChildren(...(history.length?history:[el("p",tr("Aucun contrôle enregistré pour cette journée."),"muted")]))
    const lines=entries.map(entry=>{
      const info=el("div","")
      const label=entry.kind==="sale"?tr("Vente"):actions[entry.kind]
      info.append(el("b",label+(entry.kind==="discount"?tr(" de ")+mad(entry.value):"")),
        el("small",date(entry.at,entry.local)+" · "+entry.operator+(entry.reason?" · "+entry.reason:"")))
      if (entry.ticketId) info.append(el("small",tr("Ticket ")+entry.ticketId))
      const line=row(info,el("b",signed(entry.delta),entry.delta<0?"danger":""))
      if (entry.ticketId) line.append(button(tr("Voir le ticket"),()=>openTicket(entry.ticketId)))
      return line
    })
    get("cashEntries").replaceChildren(...(lines.length?lines:[el("p",tr("Aucun mouvement pour cette journée."),"muted")]))
    body.hidden=false
  }

  async function load(message="") {
    if (pending || root.hidden) return
    const run=++version
    const selected=picker.value
    if (selected!==current?.date) {
      current=null
      opening.value=counted.value=note.value=""
      body.hidden=true
    }
    if (!selected) {
      status.textContent=tr("Sélectionnez une date.")
      loading=false
      calculate()
      return
    }
    loading=true
    calculate()
    status.textContent=tr("Chargement du journal…")
    try {
      const data=await request("cash?date="+encodeURIComponent(selected))
      if (run!==version) return
      if (current && current.revision!==data.revision && counted.value) {
        counted.value=""
        message=tr("Le journal a changé. Vérifiez les mouvements et recomptez les espèces.")
      }
      current=data
      render(data)
      status.textContent=message
    } catch {
      if (run!==version) return
      body.hidden=true
      status.textContent=tr("Journal indisponible. Actualisez pour réessayer.")
    } finally {
      if (run===version) {loading=false;calculate()}
    }
  }
  picker.onchange=()=>load()
  get("cashForm").onsubmit=async event=>{
    event.preventDefault()
    if (save.disabled || body.hidden) return
    pending??={id:crypto.randomUUID(),date:current.date,revision:current.revision,
      opening:tender(opening.value),counted:tender(counted.value),note:note.value.trim()}
    busy=true
    calculate()
    try {
      await request("cash",pending)
      pending=null
      counted.value=note.value=""
      await load(tr("Contrôle enregistré. La caisse reste ouverte."))
    } catch(err) {
      if ([400,409].includes(err.status)) {
        pending=null
        await load(err.status===409?tr("Journal modifié. Vérifiez les montants."):tr("Vérifiez les montants et la note."))
      } else status.textContent=tr("Enregistrement incertain. Réessayez le même contrôle.")
    } finally {busy=false;calculate()}
  }
  return today=>{
    if (!picker.value) picker.value=today
    return load()
  }
}
