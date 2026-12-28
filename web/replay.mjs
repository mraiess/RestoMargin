import {mad} from "./app.mjs"
import {t} from "./insight.mjs"

export function timeline(tickets,history){
  const events=[]
  const receipts=new Map()
  for(const ticket of tickets){
    const {ticketId:id,total,number}=ticket.receipt
    receipts.set(id,ticket)
    events.push({at:ticket.at,local:ticket.local,kind:"sale",value:total,number,id,operator:ticket.operator})
    for(const e of ticket.events) events.push({...e,number,id,note:e.reason})
  }
  for(const e of history){
    const ticket=receipts.get(e.id)
    const minutes=ticket && e.kind==="kitchen"?Math.max(0,Math.floor((Date.parse(e.at)-Date.parse(ticket.at))/60000)):undefined
    events.push({...e,minutes})
  }
  return events.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at) || (a.kind==="open"?-1:b.kind==="open"?1:0))
}

export function replay({get,button,row,el,inspect}){
  const panel=get("replay"),slider=get("scrub"),play=get("play"),picker=get("window"),day=get("replayDate")
  let all=[],events=[],index=0,timer,receipts
  const names={sale:t("Paiement","Paid"),refund:t("Remboursement","Refund"),cancel:t("Annulation","Cancellation"),
    discount:t("Remise","Discount"),open:t("Ouverture","Opened"),expense:t("Dépense","Expense"),order:t("Commande en attente","Held order"),
    discard:t("Abandon","Discarded"),review:t("Contrôle","Review"),close:t("Clôture","Closed"),waste:t("Perte","Waste")}
  const status=[t("À lancer","Queued"),t("En préparation","Cooking"),t("Prête","Ready"),t("Remise au client","Collected")]
  function stop(){clearInterval(timer);timer=null;play.textContent=t("Lecture","Play")}
  function draw(){
    slider.value=String(index)
    const e=events[index],display=get("moment")
    display.replaceChildren()
    get("past").disabled=index===0
    get("future").disabled=index>=events.length-1
    slider.disabled=play.disabled=events.length<2
    if(!e){stop();display.textContent=t("Aucun événement.","No events.");return}
    let label=names[e.kind]
    if(e.kind==="kitchen") label=(e.action==="undo"?t("Retour · ","Undo · "):e.action==="item"?t("Ligne · ","Line · "):"")+status[e.stage]
    display.append(row(el("small",e.local.replace("T"," ")+" · "+e.operator),el("b",(index+1)+" / "+events.length)),
      row(el("strong",label+(e.number?" · #"+e.number:"")),el("b",e.value==null?"":mad(e.value))))
    if(e.note) display.append(el("p",e.note))
    if(e.minutes!=null) display.append(el("p",e.minutes+t(" min depuis le paiement"," min since payment"),e.minutes>=10 && e.stage<3?"danger":"muted"))
    if(e.difference!=null) display.append(el("p",t("Écart","Difference")+" · "+mad(e.difference)))
    const ticket=receipts.get(e.id)
    if(ticket) display.append(button(t("Voir le ticket","View receipt"),()=>{stop();inspect(ticket)}))
  }
  function select(reset=true){
    if(reset){stop();index=0}
    const from=Number(picker.value)
    day.disabled=!!picker.value
    if(day.disabled){
      const until=all.findIndex((e,i)=>i>from && e.kind==="open")
      events=all.slice(from,until<0?undefined:until)
    }else events=all.filter(e=>e.local.startsWith(day.value))
    index=Math.min(index,Math.max(0,events.length-1))
    slider.max=String(Math.max(0,events.length-1))
    draw()
  }
  picker.onchange=day.onchange=()=>select()
  slider.oninput=()=>{stop();index=Number(slider.value);draw()}
  get("past").onclick=()=>{stop();index--;draw()}
  get("future").onclick=()=>{stop();index++;draw()}
  play.onclick=()=>{
    if(timer) return stop()
    if(index===events.length-1) index=0
    draw()
    play.textContent=t("Pause","Pause")
    timer=setInterval(()=>{
      if(!panel.open || get("sales").hidden || index>=events.length-1) return stop()
      index++;draw()
      if(index===events.length-1) stop()
    },1800)
  }
  panel.ontoggle=()=>{if(!panel.open) stop()}
  return {stop,update(tickets,insights,today){
    receipts=new Map(tickets.map(r=>[r.receipt.ticketId,r]))
    all=timeline(tickets,insights.serviceHistory??[])
    if(!day.value) day.value=today
    const active=picker.value
    const choices=all.flatMap((e,i)=>{
      if(e.kind!=="open") return []
      const o=el("option",e.local.replace("T"," ")+" · "+e.operator)
      o.value=String(i);o.selected=active===o.value
      return [o]
    })
    const date=el("option",t("Par date","By date"));date.value=""
    picker.replaceChildren(date,...choices.reverse())
    select(false)
  }}
}
