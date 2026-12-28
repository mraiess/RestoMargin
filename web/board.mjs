import {launchScreen,applyBrand} from "./screens.mjs"

const $=id=>document.getElementById(id)
const counter=location.pathname==="/counter"
const kitchen=location.pathname==="/kitchen",single=location.pathname==="/track"
let french=new URLSearchParams(location.search).get("lang")!=="en"
let dark=false,key=location.hash.slice(1)
const pairing=!single && key.startsWith("pair-")
if(pairing) key=key.slice(5)
try {
  const slot="rm:screen:"+location.pathname
  if(key && !pairing) sessionStorage.setItem(slot,key)
  else if(pairing) sessionStorage.removeItem(slot)
  else key=sessionStorage.getItem(slot)??""
  dark=localStorage.getItem("rm:theme")==="dark"
  history.replaceState(null,"",location.pathname+location.search)
} catch { /* Fragment access still works without storage. */ }
const t=(en,fr)=>french?fr:en
const el=(tag,text,cls)=>{
  const node=document.createElement(tag)
  if(text!==undefined) node.textContent=text
  if(cls) node.className=cls
  return node
}
const icon=name=>{
  const node=$("icon-"+name).cloneNode(true)
  node.removeAttribute("id")
  return node
}
const stages=()=>[t("New orders","À lancer"),t("Cooking","En préparation"),t("Ready","Prêtes")]
let state,filter="",lane=0,offset=0,previous,busy=false,expired=false,loading=false,revision=0
async function api(path,body){
  const response=await fetch("/api/"+path,{method:body?"POST":"GET",body:JSON.stringify(body),
    signal:AbortSignal.timeout(7500),headers:{"Content-Type":"application/json",Authorization:"Bearer "+key}})
  if(!response.ok) throw Object.assign(Error(),{status:response.status})
  return response.json()
}
function warn(text){
  $("warning").hidden=!text
  $("warning").textContent=text
}
function failed(error){
  if([401,403,404].includes(error.status)){
    expired=true
    state=null
    document.querySelector(".store").textContent=""
    for(const id of ["customer","kitchen","track","guestBill"]) $(id).replaceChildren()
    warn(single?t("This link has expired.","Ce lien a expiré."):t("Screen disconnected. Reopen from the till.","Écran déconnecté. Rouvrez depuis la caisse."))
    return
  }
  if(counter){state=null;$("guestBill").replaceChildren()}
  warn(t("Connection lost. Check the status before continuing.","Connexion perdue. Vérifiez l’état avant de continuer."))
}
async function refresh(){
  if(expired || busy || loading) return
  const run=revision
  loading=true
  try {
    const data=await api(single?"track":"board")
    if(run!==revision) return
    warn("")
    if(!single) {
      offset=data.now-Date.now()
      if(kitchen) document.querySelector("time").textContent=data.local.slice(11)
      delete data.now
      delete data.local
    }
    if(JSON.stringify(data)!==JSON.stringify(state)){
      state=data
      render()
    }
  } catch(error){if(run===revision) failed(error)}
  finally {loading=false}
}
let notice
function announce(message){
  $("status").textContent=message
  $("status").classList.remove("sr")
  clearTimeout(notice)
  notice=setTimeout(()=>$("status").classList.add("sr"),2500)
}
async function update(order,action,index){
  if(busy||expired) return
  busy=true
  ++revision
  $("kitchen").inert=true
  try {
    const result=await api("board",{number:order.number,version:order.version,action,index})
    if(action==="advance"){
      previous={number:order.number,version:result.version}
      filter=""
      announce("#"+order.number+" · "+(stages()[order.stage+1]??t("Picked up","Remise au client")))
    }else if(action==="undo" || previous?.number===order.number) previous=null
  } catch(error){
    if(error.status===409){
      previous=null
      announce(t("Already changed. Check the ticket.","Commande modifiée. Vérifiez le ticket."))
    }else failed(error)
  } finally {
    busy=false
    loading=false
    $("kitchen").inert=false
    if(!expired) $("undo").disabled=!previous
    await refresh()
  }
}
function matches(o){
  return !filter || (o.stage<2 && o.items.some((p,i)=>p.name===filter && !o.done.includes(i)))
}
function graphic(name){
  const kind=[[/fries|frites/i,"fries"],[/burger/i,"burger"],[/tacos/i,"tacos"],[/panini/i,"panini"],[/juice|jus/i,"juice"],[/water|eau/i,"water"]].find(([re])=>re.test(name))?.[1]
  if(!kind) return icon("utensils")
  const img=document.querySelector('#art [data-dish="'+kind+'"]').cloneNode(true)
  img.setAttribute("aria-hidden","true")
  return img
}
function totals(){
  const sums=new Map()
  for(const order of state.orders) if(order.stage<2){
    order.items.forEach(({name,quantity},i)=>{
      if(!order.done.includes(i)) sums.set(name,(sums.get(name)??0)+quantity)
    })
  }
  if(!sums.has(filter)) filter=""
  const node=$("totals")
  node.replaceChildren()
  if(!sums.size) return
  const title=el("div")
  title.append(icon("cooking-pot"),el("b",t("To make","À préparer")))
  node.append(title)
  for(const [name,count] of sums){
    const button=el("button")
    button.setAttribute("aria-pressed",String(filter===name))
    button.append(graphic(name),el("strong",count),el("span",name))
    button.onclick=()=>{
      filter=filter===name?"":name
      lane=state.orders.some(o=>o.stage===0 && matches(o))?0:1
      render()
      node.children[[...sums.keys()].indexOf(name)+1]?.focus()
    }
    node.append(button)
  }
}
function card(order){
  const {number,stage,out,without,note}=order
  const box=el("article")
  box.id="order"+number
  const head=el("div",undefined,"ticket row")
  const type=el("span",undefined,"type row")
  type.append(icon(out?"shopping-bag":"utensils"),out?t("Takeaway","À emporter"):t("Dine in","Sur place"))
  const timer=el("span",undefined,"timer row")
  timer.dataset.start=String(Date.parse(order.ready||order.at))
  timer.title=stage===2?t("Waiting for collection","Attente au comptoir"):t("Since payment","Depuis le paiement")
  timer.append(icon("timer"),el("span"))
  const heading=el("h3","#"+number)
  heading.id="id"+number
  head.append(heading,type,timer)
  const body=el("div",undefined,"items")
  order.items.forEach(({quantity,name,extra},index)=>{
    const row=el(stage===2?"div":"button",undefined,"line row")
    row.append(el("b",quantity),el("span",(extra?t("Extra · ","Supplément · "):"")+name))
    if(stage!==2){
      const checked=order.done.includes(index)
      row.setAttribute("aria-pressed",String(checked))
      row.setAttribute("aria-describedby",heading.id)
      const check=el("i")
      if(checked) check.append(icon("check"))
      row.append(check)
      row.onclick=()=>update(order,"item",index)
    }
    body.append(row)
  })
  if(without) body.append(el("span",t("Without ","Sans ")+without,"note"))
  if(note) body.append(el("span",note,"note"))
  const next=el("button",undefined,"next")
  next.append(icon(["arrow-right","check","hand-platter"][stage]),
    [t("Start cooking","Commencer"),t("Mark ready","Marquer prête"),t("Picked up","Remise au client")][stage])
  next.setAttribute("aria-describedby",heading.id)
  next.onclick=()=>update(order,"advance")
  box.append(head,body,next)
  return box
}
function lanes(){
  totals()
  $("steps").replaceChildren()
  $("lanes").replaceChildren()
  stages().forEach((title,i)=>{
    const orders=state.orders.filter(o=>o.stage===i && matches(o))
    if(i===2) orders.sort((a,b)=>b.ready.localeCompare(a.ready))
    const area=el("section")
    area.id="lane"+i
    area.className="lane s"+i+(i===lane?" selected":"")
    for(const tag of ["button","h2"]){
      const heading=el(tag,undefined,"stage row s"+i)
      heading.append(icon(["clipboard-list","flame","bell-ring"][i]),el("span",title),el("b",orders.length))
      if(tag==="button"){
        heading.setAttribute("aria-pressed",String(i===lane))
        heading.onclick=()=>{lane=i;render();$("steps").children[i].focus()}
        $("steps").append(heading)
      }else area.append(heading)
    }
    for(const order of orders) area.append(card(order))
    if(!orders.length) area.append(el("div",filter?t("No matches","Aucun résultat"):t("No orders","Aucune commande"),"empty"))
    $("lanes").append(area)
  })
  $("undo").disabled=!previous
  $("undo").onclick=()=>update(previous,"undo")
  $("undo").title=t("Undo last handoff","Annuler la dernière étape")
  $("undo").setAttribute("aria-label",$("undo").title)
  $("undo").replaceChildren(icon("undo-2"))
  $("pickup").replaceChildren(icon("monitor"),t("Pickup display","Écran de retrait"),icon("external-link"))
  $("pickup").onclick=()=>launchScreen(api,"pickup").catch(e=>warn(e.message||t("Cannot open display.","Écran indisponible.")))
  tick()
}
function guest(){
  for(const ready of [true,false]){
    const panel=$(ready?"ready":"making")
    const heading=el("h2",undefined,"row")
    heading.append(icon(ready?"bell-ring":"flame"),ready?t("Ready to collect","À retirer"):t("Being prepared","En préparation"))
    const numbers=el("div",undefined,"numbers")
    for(const order of state.orders.filter(o=>(o.stage===2)===ready)){
      const code=el("b",order.number)
      code.dataset.number=order.number
      numbers.append(code)
    }
    if(!numbers.childElementCount) numbers.append(el("p",ready?t("Watch for your number","Votre numéro s’affichera ici"):t("No orders","Aucune commande")))
    panel.replaceChildren(heading,numbers)
  }
}
function waitText(){
  return state.wait?t("Estimated wait · ","Attente estimée · ")+state.wait.low+"–"+state.wait.high+" min":""
}
function counterView(){
  const box=$("guestBill"),bill=state.bill
  box.hidden=false
  const mad=n=>(n/100).toFixed(2)+" MAD"
  function line(a,b,cls=""){
    const div=el("div",undefined,"row "+cls)
    div.append(el("span",a),el("b",b))
    box.append(div)
  }
  box.replaceChildren(el("small",state.name))
  if(!bill){
    box.append(icon("utensils"),el("h1",t("Welcome","Bienvenue")),el("p",t("Your order will appear here.","Votre commande apparaîtra ici.")))
    return
  }
  if(bill.paid){
    box.append(icon("check-check"),el("h1",t("Paid · #","Encaissé · #")+bill.number))
    line("Total",mad(bill.total))
    line(t("Change","À rendre"),mad(bill.change),"due")
    box.append(el("p",state.brand?.footer||t("Thank you!","Merci !")))
    return
  }
  box.append(el("h1",bill.out?t("Takeaway","À emporter"):t("Dine in","Sur place")))
  for(const p of bill.items) line(p.quantity+" × "+p.name+(p.extra?t(" · Extra"," · Supplément"):""),mad(p.value))
  if(bill.without) box.append(el("p",t("Without ","Sans ")+bill.without,"note"))
  if(bill.discount) line(t("Discount","Remise"),"−"+mad(bill.discount))
  line("Total",mad(bill.total),"due")
  if(bill.tender!==null){
    line(t("Cash received","Espèces reçues"),mad(bill.tender))
    line(bill.change<0?t("Remaining","Reste à payer"):t("Change","À rendre"),mad(Math.abs(bill.change)))
  }
  if(state.wait) box.append(el("p",waitText()))
  const ack=el("button",state.confirmed?t("Order checked","Commande vérifiée"):t("My order is correct","Ma commande est correcte"))
  ack.id="confirmBasket"
  ack.disabled=state.confirmed
  const revision=state.revision
  ack.onclick=async()=>{
    ack.disabled=true
    try{
      await api("board",{action:"confirm",revision})
      await refresh()
    } catch(e){
      ack.disabled=false
      if(e.status===409) announce(t("Please check the updated order.","Vérifiez la nouvelle commande."))
      else failed(e)
    }
  }
  box.append(ack,el("small",t("Payment is taken at the till.","Le paiement se fait en caisse.")))
}
function track(){
  const status=[t("Order received","Commande reçue"),t("Being prepared","En préparation"),t("Ready to collect","À retirer"),t("Picked up","Commande remise"),t("Cancelled","Commande annulée")]
  const hint=[
    t("We’ll show you here when cooking starts.","Le début de la préparation s’affichera ici."),
    t("Keep this page open to see when your order is ready.","Gardez cette page ouverte pour suivre votre commande."),
    t("Show this number at the counter.","Présentez ce numéro au comptoir."),
    t("Enjoy your meal!","Bon appétit !"),
    t("Please see the team at the counter.","Adressez-vous à l’équipe au comptoir.")
  ]
  const stage=state.stage
  const progress=el("div",undefined,"milestones")
  progress.setAttribute("aria-hidden","true")
  if(stage<4) for(let n=0;n<4;n++) progress.append(el("i",undefined,n<=stage?"complete":""))
  $("track").dataset.stage=stage
  $("track").replaceChildren(el("b",state.name),icon(["clipboard-list","flame","bell-ring","check-check","undo-2"][stage]),
    el("strong","#"+state.number),el("h1",status[stage]),el("p",hint[stage]),progress)
}
function tick(){
  if(!kitchen || expired) return
  const now=Date.now()+offset
  for(const timer of document.querySelectorAll("[data-start]")){
    const secs=Math.max(0,Math.floor((now-Number(timer.dataset.start))/1000))
    timer.lastChild.textContent=[Math.floor(secs/60),secs%60].map(n=>String(n).padStart(2,"0")).join(":")
    timer.classList.toggle("late",secs>=600 && !timer.closest(".s2"))
  }
}
function render(){
  document.documentElement.lang=french?"fr":"en"
  document.documentElement.dataset.theme=dark?"dark":"light"
  document.title="RestoMargin · "+(kitchen?t("Kitchen","Cuisine"):(counter?t("Counter","Comptoir"):t("Pickup","Retrait")))
  $("demo").textContent=single?t("Order","Commande"):kitchen?t("Kitchen","Cuisine"):(counter?t("Counter","Comptoir"):t("Pickup","Retrait"))
  $("lang").textContent=french?"EN":"FR"
  $("lang").onclick=()=>{french=!french;render()}
  $("theme").replaceChildren(icon(dark?"sun":"moon"))
  $("theme").setAttribute("aria-label",t("Switch theme","Changer le thème"))
  $("theme").onclick=()=>{dark=!dark;render()}
  $("full").hidden=!document.fullscreenEnabled||single
  $("full").replaceChildren(icon(document.fullscreenElement?"minimize":"maximize"))
  $("full").setAttribute("aria-label",t("Full screen","Plein écran"))
  $("full").onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
  document.querySelector(".brand i").replaceChildren(icon("chef-hat"))
  if(!state) return
  applyBrand(document,state.brand)
  document.querySelector(".store").textContent=state.name
  document.querySelector(".store").hidden=single
  if(counter) counterView()
  else if(single){
    $("track").hidden=false
    track()
    if(state.wait) $("track").append(el("small",waitText()))
  }else if(kitchen){
    $("kitchen").hidden=false
    const flag=$("loadFlag")
    flag.setAttribute("aria-pressed",String(state.busy))
    flag.textContent=state.busy?t("Clear rush","Fin du rush"):t("Busy · 15 min","Rush · 15 min")
    flag.onclick=async()=>{
      if(busy || expired) return
      busy=true
      ++revision
      flag.disabled=true
      try{await api("board",{action:"load",busy:!state.busy})}
      catch(error){failed(error)}
      finally{busy=false;flag.disabled=false;await refresh()}
    }
    document.querySelector("#kitchen h1").textContent=t("Kitchen board","Écran cuisine")
    lanes()
  }else {
    $("customer").hidden=false
    document.querySelector("#customer h1").textContent=t("Order pickup","Retrait des commandes")
    guest()
  }
}
render()
document.addEventListener("fullscreenchange",render)
if(pairing){
  try {
    const auth=await api("claim",{scope:counter?"counter":kitchen?"kitchen":"pickup"})
    key=auth.token
    try {sessionStorage.setItem("rm:screen:"+location.pathname,key)} catch { /* session only */ }
  }catch{failed({status:401})}
}
refresh()
setInterval(tick,1000)
setInterval(refresh,counter?750:single?4000:1800)
document.addEventListener("visibilitychange",()=>{if(!document.hidden) refresh()})
