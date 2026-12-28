import {mad,tender} from "./app.mjs"
import {locale} from "./language.mjs"
import {summarize} from "./export.mjs"
import {series,rankDishes} from "./analytics.mjs"

const t=(fr,en)=>locale==="fr-FR"?fr:en

export function simulate(price,cost,proposal,units){
  if(!units || ![price,cost,proposal,units].every(x=>Number.isSafeInteger(x)&&x>=0)) return null
  const unit=proposal-cost,before=(price-cost)*units,after=unit*units
  if(!Number.isSafeInteger(before)||!Number.isSafeInteger(after)) return null
  const needed=unit>0 && before>0?Number((BigInt(before)+BigInt(unit)-1n)/BigInt(unit)):null
  return {unit,before,after,needed}
}
export function accuracy(rows){
  let total=0,inRange=0,late=0
  for(const r of rows){
    if(!r.forecast || r.stage===4 || r.events?.some(e=>e.kind==="cancel")) continue
    const minutes=(Date.parse(r.ready)-Date.parse(r.at))/60000
    if(!(minutes>=0)) continue
    total++
    if(minutes>r.forecast.high) late++
    else if(minutes>=r.forecast.low) inRange++
  }
  return {total,inRange,late}
}
export function rush(rows){
  const hours=new Map()
  for(const r of rows){
    const hh=r.local.slice(11,13)
    const bucket=hours.get(hh)??{hour:hh,count:0,wait:[],prep:[],pickup:[]}
    bucket.count++
    if(r.stage!==4 && !r.events?.some(e=>e.kind==="cancel")){
      for(const [k,start,end] of [["wait",r.at,r.cooking],["prep",r.cooking,r.ready],["pickup",r.ready,r.collected]]){
        const ms=Date.parse(end)-Date.parse(start)
        if(ms>=0) bucket[k].push(ms)
      }
    }
    hours.set(hh,bucket)
  }
  const mean=values=>values.length?Math.round(values.reduce((x,y)=>x+y,0)/values.length/1000):null
  return [...hours.values()].sort((a,b)=>b.count-a.count||a.hour.localeCompare(b.hour))
    .map(b=>({hour:b.hour,count:b.count,wait:mean(b.wait),prep:mean(b.prep),pickup:mean(b.pickup)}))
}
const duration=seconds=>seconds==null?"—":Math.floor(seconds/60)+"m "+seconds%60+"s"
export function performanceViews({el,get,row,button,list,openHour}){
  let choices=[],productKey
  const select=get("simulationDish")
  function quote(){
    const p=choices.find(x=>x.sku===select.value)
    const output=get("simulationQuote")
    if(!p){output.textContent=t("Créez un produit pour simuler son prix.","Add a product to simulate a price.");return}
    const scenario=simulate(p.price,p.cost,tender(get("testPrice").value),Number(get("testUnits").value))
    if(!scenario){output.textContent=t("Vérifiez le prix et la quantité.","Check price and quantity.");return}
    const {before,after,unit,needed}=scenario
    output.replaceChildren(row(el("span",t("Prix actuel","Current price")),el("b",mad(p.price))),
      row(el("span",t("Coût unitaire","Unit cost")),el("b",mad(p.cost))),
      row(el("span",t("Nouvelle marge unitaire","New margin per unit")),el("b",mad(unit),unit<=0?"danger":"")),
      row(el("span",t("Marge sur ce volume","Gross margin at this volume")),el("b",mad(before)+" → "+mad(after))),
      row(el("span",t("Variation","Change")),el("b",mad(after-before),after<before?"danger":"")))
    const note=needed!==null?t("Unités pour conserver la marge actuelle","Units needed to match current gross margin")+" · "+needed:
      unit<=0?t("Le prix proposé ne dépasse pas le coût.","The proposed price is at or below cost."):t("La marge actuelle est nulle ou négative.","The current margin is zero or negative.")
    output.append(el("p",note,"calculation"))
  }
  select.onchange=()=>{
    const product=choices.find(x=>x.sku===select.value)
    get("testPrice").value=product?(product.price/100).toFixed(2):""
    quote()
  }
  get("testPrice").oninput=get("testUnits").oninput=quote
  function simulator(products){
    const next=JSON.stringify(products.map(p=>[p.sku,p.price,p.name,p.cost]))
    if(productKey===next) return
    productKey=next
    choices=products
    const previous=select.value
    select.replaceChildren(...products.map(p=>{
      const option=el("option",p.name+" · "+p.sku)
      option.value=p.sku
      option.selected=previous===p.sku
      return option
    }))
    if(previous && previous===select.value) quote()
    else select.onchange()
  }
  function service(tickets,period,insights,today,asOf){
    const current=series(tickets,"today",today,insights.expenses)
    const totals=summarize(current.rows)
    const top=rankDishes(current.rows).ranking[0]
    const cancelled=current.rows.filter(p=>p.events.some(e=>e.kind==="cancel")).length
    const lost=(from,to)=>insights.waste.filter(w=>w.local.slice(0,10)>=from && w.local.slice(0,10)<=to).reduce((sum,w)=>sum+w.value,0)
    get("dailyDate").textContent=today
    get("briefing").replaceChildren(
      row(el("span",t("Ventes nettes","Net sales")),el("strong",mad(totals.cash))),
      row(el("span",t("Marge brute","Gross margin")),el("strong",mad(totals.margin))),
      row(el("span",t("Dépenses enregistrées","Recorded expenses")),el("strong",mad(current.expenses))),
      row(el("span",t("Marge après dépenses","Margin after expenses")),el("strong",mad(totals.margin-current.expenses))),
      row(el("span",t("Pertes hors caisse","Waste, separate from cash")),el("strong",mad(lost(today,today)))),
      row(el("span",t("Remboursements sur ces ventes","Refunds on these sales")),el("strong",mad(totals.refunds))),
      row(el("span",t("Tickets annulés","Cancelled orders")),el("strong",String(cancelled))),
      row(el("span",t("Meilleure contribution","Top margin contribution")),el("strong",top?top.name+" · "+mad(top.margin):"—")))
    const late=current.rows.filter(p=>(p.stage===0 || p.stage===1) && Date.parse(asOf)-Date.parse(p.at)>=600000).length
    get("dailyFlag").textContent=[
      late?late+t(" en préparation depuis 10 min ou plus"," waiting 10 min or longer"):"",
      insights.review?t("Écart de caisse à vérifier","Cash variance to review"):"",
      current.rows.some(p=>p.margin<0)?t("Ventes à marge négative","Sales with negative margins"):""
    ].filter(Boolean).join(" · ")
    const {total,inRange,late:overdue}=accuracy(period.rows)
    get("accuracy").textContent=total?t("Dans le délai estimé au paiement","Within the range estimated at payment")+" · "+inRange+" / "+total+
      " · "+overdue+t(" en retard"," late"):t("Aucune estimation à comparer pour cette période.","No estimates to compare for this period.")
    const hours=rush(period.rows)
    get("lostValue").textContent=mad(lost(period.from,period.to))
    get("busyHour").textContent=hours.length?hours[0].hour+"h · "+hours[0].count+" "+t("tickets","orders"):""
    list("rushList",hours.map(h=>{
      const link=button(h.hour+":00",()=>openHour(period.from,period.to,h.hour))
      const visual=el("meter")
      visual.min=0;visual.max=hours[0].count;visual.value=h.count
      visual.setAttribute("aria-label",t("Tickets","Orders")+" "+h.hour+"h")
      const label=el("div",undefined,"rushLine")
      label.append(link,visual,el("b",String(h.count)),el("span",duration(h.wait)),el("span",duration(h.prep)),el("span",duration(h.pickup)))
      return label
    }),t("Aucune vente sur la période.","No sales in this period."))
  }
  return {simulator,service}
}
