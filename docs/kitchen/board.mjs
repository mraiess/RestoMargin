// This demo shares synthetic tickets across tabs on the preview origin only.
const $=id=>document.getElementById(id)
const kitchen=location.pathname!=="/pickup"
const key="rm:kitchen:demo:v1"
let memoryOnly=false
function read(name){
  try {return JSON.parse(localStorage.getItem(name))}
  catch {memoryOnly=true;return null}
}
function save(name,value){
  try {localStorage.setItem(name,JSON.stringify(value))}
  catch {memoryOnly=true}
}
let french=read(key+":fr")??false
let dark=read(key+":dark:"+kitchen)??false
let filter="",lane=0,previous=null
const t=(en,fr)=>french?fr:en
const dishes={
  burger:["Atlas burger","Burger Atlas"],fries:["Fries","Frites"],tacos:["Chicken tacos","Tacos poulet"],
  panini:["Panini","Panini"],juice:["Orange juice","Jus d’orange"],water:["Water","Eau"]
}
const samples=[
  {items:{burger:2,fries:2},note:["No onions","Sans oignons"],out:true},
  {items:{tacos:1,juice:1}},
  {items:{tacos:2,fries:1,water:1},note:["Sauce on the side","Sauce à part"]},
  {items:{panini:2,fries:1},out:true},
  {items:{burger:1,juice:1},out:true},
  {items:{panini:1,water:1}}
]
function ticket(id,recipe,stage=0,age=0,readyAge=0){
  return {id,recipe,stage,at:Date.now()-age*1000,ready:stage===2?Date.now()-readyAge*1000:0,done:[]}
}
function service(){
  return {next:352,orders:[ticket(350,0,0,143),ticket(351,1,0,47),ticket(348,2,1,665),
    ticket(349,3,1,318),ticket(347,4,2,572,52),ticket(346,5,2,698,114)]}
}
function load(){
  const data=read(key)
  if(data && Array.isArray(data.orders) && Date.now()-data.updated<3600000) return data
  const state={...service(),updated:Date.now()}
  save(key,state)
  return state
}
let state=load()
function el(tag,text,cls){
  const node=document.createElement(tag)
  if (text!==undefined) node.textContent=text
  if (cls) node.className=cls
  return node
}
function icon(name){
  const node=$("icon-"+name).cloneNode(true)
  node.removeAttribute("id")
  return node
}
function action(node,name,label,fn,compact=false) {
  node.replaceChildren(icon(name))
  node.title=label
  node.setAttribute("aria-label",label)
  if(!compact) node.append(el("span",label))
  node.onclick=fn
  return node
}
function activeStage(){
  return [t("New orders","À lancer"),t("Cooking","En préparation"),t("Ready","Prêtes")]
}
function stepIcon(index){return ["clipboard-list","flame","bell-ring"][index]}
function commit(edit,message){
  previous=structuredClone(state)
  edit()
  persist(message)
}
let notice
function persist(message){
  state.updated=Date.now()
  save(key,state)
  render()
  $("status").textContent=message
  $("status").classList.remove("sr")
  clearTimeout(notice)
  notice=setTimeout(()=>$("status").classList.add("sr"),2400)
}
window.addEventListener("storage",event=>{
  if(event.key!==key || !event.newValue) return
  state=JSON.parse(event.newValue)
  previous=null
  render()
})
const names=id=>t(...dishes[id])
function totals(){
  const sums={}
  for(const order of state.orders){
    if(order.stage===2) continue
    for(const [id,qty] of Object.entries(samples[order.recipe].items)){
      if(!order.done.includes(id)) sums[id]=(sums[id]||0)+qty
    }
  }
  if(!sums[filter]) filter=""
  const list=$("totals")
  const title=el("div")
  title.append(icon("cooking-pot"),el("b",t("To make","À préparer")))
  list.replaceChildren(title)
  if(!Object.keys(sums).length) list.append(el("p",t("All caught up","Tout est prêt")))
  for(const id of Object.keys(dishes)){
    if(!sums[id]) continue
    const button=el("button")
    button.dataset.filter=id
    button.setAttribute("aria-pressed",String(filter===id))
    button.title=t("Filter by ","Filtrer par ")+names(id)
    const graphic=document.querySelector('#art [data-dish="'+id+'"]').cloneNode(true)
    graphic.setAttribute("aria-hidden","true")
    button.append(graphic,el("strong",sums[id]),el("span",names(id)))
    button.onclick=()=>{
      filter=filter===id?"":id
      if(filter) lane=state.orders.some(o=>o.stage===0 && matches(o))?0:1
      render()
    }
    list.append(button)
  }
}
function matches(order){
  return !filter || (order.stage<2 && samples[order.recipe].items[filter] && !order.done.includes(filter))
}
function list(stage){
  return state.orders.filter(o=>o.stage===stage).sort((a,b)=>stage===2?b.ready-a.ready:a.at-b.at)
}
function card(order){
  const {id,stage,recipe}=order
  const {items,note,out}=samples[recipe]
  const box=el("article")
  box.id="order"+id
  const head=el("div",undefined,"ticket row")
  const type=el("span",undefined,"type row")
  type.append(icon(out?"shopping-bag":"utensils"),out?t("Takeaway","À emporter"):t("Dine in","Sur place"))
  const timer=el("span",undefined,"timer row")
  timer.dataset.start=order.ready||order.at
  timer.title=stage===2?t("Time waiting at pickup","Attente au comptoir"):t("Time since payment","Temps depuis le paiement")
  timer.append(icon("timer"),el("span"))
  const number=el("h3","#"+id)
  number.id="number"+id
  head.append(number,type,timer)
  const body=el("div",undefined,"items")
  for(const [dish,qty] of Object.entries(items)){
    const done=order.done.includes(dish)
    const row=el(stage===2?"div":"button",undefined,"line row")
    row.append(el("b",qty),el("span",names(dish)))
    if(stage!==2){
      row.dataset.item=dish
      row.setAttribute("aria-pressed",String(done))
      row.setAttribute("aria-describedby",number.id)
      const check=el("i")
      if(done) check.append(icon("check"))
      row.append(check)
      row.onclick=()=>commit(()=>{
        if(done) order.done=order.done.filter(v=>v!==dish)
        else order.done.push(dish)
      },"#"+id+" · "+names(dish))
    }
    body.append(row)
  }
  if(note) body.append(el("span",t(...note),"note"))
  const label=[t("Start cooking","Commencer"),t("Mark ready","Marquer prête"),t("Picked up","Remise au client")][stage]
  const next=action(el("button",undefined,"next"),["arrow-right","check","hand-platter"][stage],label,()=>{
    commit(()=>{
      if(stage===2) state.orders=state.orders.filter(o=>o.id!==id)
      else {
        order.stage++
        if(order.stage===2) order.ready=Date.now()
      }
      filter=""
    },"#"+id+" · "+(stage===2?label:activeStage()[stage+1]))
  })
  next.setAttribute("aria-label",label+" #"+id)
  box.append(head,body,next)
  return box
}
function lanes(){
  $("steps").replaceChildren()
  $("lanes").replaceChildren()
  activeStage().forEach((name,index)=>{
    const orders=list(index).filter(matches)
    const area=el("section")
    area.id="lane"+index
    area.className="lane s"+index+(index===lane?" selected":"")
    for(const tag of ["button","h2"]){
      const heading=el(tag,undefined,"stage row s"+index)
      heading.append(icon(stepIcon(index)),el("span",name),el("b",orders.length))
      if(tag==="button"){
        heading.setAttribute("aria-pressed",String(lane===index))
        heading.onclick=()=>{lane=index;render()}
        $("steps").append(heading)
      } else area.append(heading)
    }
    for(const order of orders) area.append(card(order))
    if(!orders.length) area.append(el("div",filter?t("No matches","Aucun résultat"):t("No orders","Aucune commande"),"empty"))
    $("lanes").append(area)
  })
}
function guest(){
  for(const ready of [true,false]){
    const panel=$(ready?"ready":"making")
    const heading=el("h2",undefined,"row")
    heading.append(icon(ready?"bell-ring":"flame"),ready?t("Ready to collect","À retirer"):t("Being prepared","En préparation"))
    const orders=ready?list(2):[...list(1),...list(0)]
    const numbers=el("div",undefined,"numbers")
    for(const order of orders){
      const code=el("b",order.id)
      code.dataset.number=order.id
      numbers.append(code)
    }
    if(!orders.length) numbers.append(el("p",ready?t("Watch for your number","Votre numéro s’affichera ici"):t("No orders","Aucune commande")))
    // Checking off a dish should never announce a ready number twice.
    const revision=JSON.stringify([french,...orders.map(o=>o.id)])
    if(panel.dataset.revision!==revision){
      panel.dataset.revision=revision
      panel.replaceChildren(heading,numbers)
    }
  }
}
function tick(){
  if(!kitchen) return
  document.querySelector("time").textContent=new Date().toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"Africa/Casablanca"})
  const digits=n=>String(n).padStart(2,"0")
  for(const timer of document.querySelectorAll("[data-start]")){
    const secs=Math.max(0,Math.floor((Date.now()-Number(timer.dataset.start))/1000))
    timer.lastChild.textContent=digits(Math.floor(secs/60))+":"+digits(secs%60)
    timer.classList.toggle("late",secs>=600 && !timer.closest(".s2"))
  }
}
function render(){
  const active=document.activeElement
  const focusedId=active.closest("article")?.id
  const lastLane=active.closest(".lane")?.id
  const dish=active.dataset.item
  const selected=active.dataset.filter
  const step=active.closest("#steps")?[...$("steps").children].indexOf(active):-1
  const root=document.documentElement
  root.lang=french?"fr":"en"
  root.dataset.theme=dark?"dark":"light"
  document.title="RestoMargin · "+(kitchen?t("Kitchen","Cuisine"):t("Pickup","Retrait"))
  $("demo").textContent=t("Demo","Démo")
  $("lang").textContent=french?"EN":"FR"
  $("lang").title=french?"English":"Français"
  $("lang").onclick=()=>{french=!french;save(key+":fr",french);render()}
  action($("theme"),dark?"sun":"moon",dark?t("Light mode","Mode clair"):t("Dark mode","Mode sombre"),()=>{
    dark=!dark;save(key+":dark:"+kitchen,dark);render()
  },true)
  $("full").hidden=!document.fullscreenEnabled
  action($("full"),document.fullscreenElement?"minimize":"maximize",t("Toggle full screen","Plein écran"),async()=>{
    if(document.fullscreenElement) await document.exitFullscreen()
    else await root.requestFullscreen()
  },true)
  $("kitchen").hidden=!kitchen
  $("customer").hidden=kitchen
  $("warning").hidden=!memoryOnly
  $("warning").textContent=t("Storage unavailable. Demo changes stay in this tab.","Stockage indisponible. Les modifications restent dans cet onglet.")
  document.querySelector(".brand i").replaceChildren(icon("chef-hat"))
  if(!kitchen){
    document.querySelector("#customer h1").textContent=t("Order pickup","Retrait des commandes")
    guest()
    return
  }
  document.querySelector("#kitchen h1").textContent=t("Kitchen board","Écran cuisine")
  action($("undo"),"undo-2",t("Undo","Annuler la dernière action"),()=>{
    state=previous;previous=null;filter="";persist(t("Undone","Action annulée"))
  },true).disabled=!previous
  action($("reset"),"rotate-ccw",t("Reset demo","Réinitialiser la démo"),()=>{
    commit(()=>{state=service();lane=0;filter=""},t("Demo reset","Démo réinitialisée"))
  },true)
  action($("pickup"),"monitor",t("Pickup display","Écran de retrait"),null)
  $("pickup").append(icon("external-link"))
  action($("add"),"plus",t("Simulate sale","Simuler une vente"),()=>{
    const id=state.next
    commit(()=>{
      state.orders.push(ticket(id,id%samples.length));state.next++;lane=0;filter=""
    },t("New order #","Nouvelle commande #")+id)
  })
  totals()
  lanes()
  tick()
  if(focusedId){
    const target=$(focusedId)?.querySelector(dish?'[data-item="'+dish+'"]':".next")
    const fallback=$(lastLane)?.querySelector(".next")
    const next=[target,fallback,$("steps").children[lane],$("undo")].find(node=>node?.getClientRects().length)
    next?.focus({preventScroll:true})
  }else if(selected) (document.querySelector('[data-filter="'+selected+'"]')??$("undo")).focus({preventScroll:true})
  else if(step>=0) $("steps").children[step].focus({preventScroll:true})
}
document.addEventListener("fullscreenchange",render)
render()
if(kitchen) setInterval(tick,1000)
