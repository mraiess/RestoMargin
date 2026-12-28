import {rankDishes,series} from "./analytics.mjs"
import {summarize} from "./export.mjs"
import {locale} from "./language.mjs"
import {mad} from "./app.mjs"
import {rush} from "./performance.mjs"
export const t=(fr,en)=>locale==="fr-FR"?fr:en
export const signed=n=>(n>0?"+":"")+mad(n)
export function previous(from,to){
  const start=Date.parse(from)
  const day=ms=>new Date(ms).toISOString().slice(0,10)
  return {from:day(2*start-Date.parse(to)-86400000),to:day(start-86400000)}
}
function items(rows){
  const result=new Map()
  for(const {receipt,costs,cost} of rows){
    receipt.items.forEach(({sku,quantity,unitPrice},i)=>{
      const p=result.get(sku)??{n:0,list:0,cost:0}
      p.list+=quantity*unitPrice
      p.n+=quantity
      p.cost+=costs?.[i]??(receipt.items.length===1?cost:0)
      result.set(sku,p)
    })
  }
  return result
}
const ratio=(amount,n,d)=>d?Number(BigInt(amount)*BigInt(n)/BigInt(d)):0
// Value today's quantities at previous average prices and costs. Assign the
// residual to mix, including new products and rounding to whole centimes.
export function bridge(before,after){
  const a=summarize(before),b=summarize(after)
  const counts=rows=>rows.reduce((n,r)=>n+r.receipt.items.reduce((s,p)=>s+p.quantity,0),0)
  const promos=rows=>rows.reduce((n,r)=>n+r.receipt.discount,0)
  const volume=ratio(a.sales+promos(before)-a.cost,counts(after)-counts(before),counts(before))
  const baseline=items(before)
  let price=0,cost=0
  const legacy=[...before,...after].some(r=>!r.costs && r.receipt.items.length>1)
  for(const [sku,p] of items(after)){
    const old=baseline.get(sku)
    if(!old) continue
    price+=p.list-ratio(old.list,p.n,old.n)
    if(!legacy) cost+=ratio(old.cost,p.n,old.n)-p.cost
  }
  const discount=promos(before)-promos(after),refund=a.refunds-b.refunds
  const mix=b.margin-a.margin-volume-price-cost-discount-refund
  return {volume,mix,price,cost,discount,refund}
}
export function classify(rows){
  const {ranking}=rankDishes(rows)
  const count=ranking.reduce((v,p)=>v+p.quantity,0)
  const sum=ranking.reduce((v,p)=>v+p.margin,0)
  return ranking.map(p=>({...p,unit:ratio(p.margin,1,p.quantity),
    group:(p.margin>0 && BigInt(p.margin)*BigInt(count)>=BigInt(sum)*BigInt(p.quantity)?0:2)+(p.quantity*ranking.length>=count?0:1)}))
}

export function insightViews({get,el,row,button,inspect,openHour,go,filter}){
  const labels=[t("Volume","Volume"),t("Répartition des plats","Dish mix"),t("Prix de vente","Selling prices"),
    t("Coûts unitaires","Unit costs"),t("Remises","Discounts"),t("Remboursements","Refunds")]
  const actions=[t("À maintenir","Keep visible"),t("À promouvoir","Promote"),t("Revoir le coût","Review costs"),t("À réévaluer","Reassess")]
  return (tickets,period,report,insights)=>{
    const {from,to,rows}=period
    const prior=previous(from,to)
    const singleToday=from===to && to===report.local.slice(0,10)
    const baseline=series(tickets,prior,from).rows.filter(r=>!singleToday || r.local.slice(11)<=report.local.slice(11))
    const amounts=summarize(rows),old=summarize(baseline)
    const title=get("changeTitle"),evidence=get("changeLines")
    get("priorDates").textContent=prior.from+" → "+prior.to+(singleToday?" · "+report.local.slice(11):"")
    evidence.replaceChildren()
    const compare=rows.length && baseline.length
    const diff=amounts.margin-old.margin
    title.textContent=compare?t("Ventes nettes ","Net sales ")+signed(amounts.cash-old.cash)+t(" · Marge brute "," · Gross margin ")+signed(diff):
      t("Deux périodes avec ventes sont nécessaires.","Sales are needed in both periods.")
    if(compare){
      const effects=Object.values(bridge(baseline,rows))
      const worst=Math.min(...effects)
      const legacy=[...baseline,...rows].some(r=>!r.costs && r.receipt.items.length>1)
      const chart=el("div","","effects")
      effects.forEach((v,i)=>{
        const bar=el("span","","effectBar")
        const mark=el("i","",v<0?"down":"")
        mark.style.width=100*Math.abs(v)/Math.max(1,...effects.map(Math.abs))+"%"
        bar.append(mark)
        chart.append(row(el("span",labels[i]),bar,el("strong",legacy && i===3?"—":signed(v),v<0?"danger":"")))
      })
      evidence.append(chart)
      if(legacy) evidence.append(el("p",t("Coûts historiques incomplets, effet inclus dans la répartition.","Historical cost gaps are included in mix."),"muted"))
      if(worst<0) evidence.append(el("b",t("Principal frein","Largest drag")+" · "+labels[effects.indexOf(worst)]+" "+mad(worst)))
      evidence.append(row(button(t("Tickets actuels","Current receipts"),()=>filter(rows)),button(t("Tickets précédents","Previous receipts"),()=>filter(baseline))))
    }
    const grid=get("matrix")
    grid.replaceChildren()
    const ranked=classify(rows)
    actions.forEach((label,index)=>{
      const group=el("div","","dishGroup")
      const dishes=ranked.filter(p=>p.group===index)
      group.append(el("strong",label+" · "+dishes.length))
      for(const p of dishes){
        const control=button(p.name,()=>filter(rows.filter(r=>r.receipt.items.some(item=>item.sku===p.sku))))
        group.append(row(control,el("small",p.quantity+" × "+mad(p.unit))))
      }
      grid.append(group)
    })
    get("engineering").hidden=!ranked.length
    const brief=get("managerAdvice")
    const current=series(tickets,"today",report.local.slice(0,10))
    const top=rush(current.rows)[0]
    const late=current.rows.filter(r=>r.ready && Date.parse(r.ready)-Date.parse(r.at)>=600000 && !r.events.some(e=>e.kind==="cancel"))
    const loss=current.rows.filter(r=>r.margin<0)
    const discounted=current.rows.filter(r=>r.receipt.discount>0)
    brief.replaceChildren()
    if(top) brief.append(button(t("Pic du jour","Today's peak")+" · "+top.hour+"h · "+top.count,()=>openHour(current.from,current.to,top.hour)))
    if(late.length) brief.append(button(t("Préparations ≥ 10 min","Prep ≥ 10 min")+" · "+late.length,()=>filter(late)))
    if(loss.length) brief.append(button(t("Ventes à perte","Negative margins")+" · "+loss.length,()=>filter(loss)))
    if(discounted.length) brief.append(button(t("Remises","Discounts")+" · "+mad(discounted.reduce((n,r)=>n+r.receipt.discount,0)),()=>filter(discounted)))
    if(insights.review) brief.append(button(t("Examiner l’écart","Review variance"),()=>go("cashReview")))
    if(current.rows.length){
      const recent=current.rows[0]
      brief.append(button(t("Dernier ticket","Last receipt")+" · "+mad(recent.cash),()=>inspect(recent)))
    }
  }
}
