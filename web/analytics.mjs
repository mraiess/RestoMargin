import {tr,locale} from "./language.mjs"
import {day} from "./export.mjs"

const hour=new Intl.DateTimeFormat("en-GB",{hour:"2-digit",hourCycle:"h23",timeZone:"Africa/Casablanca"})
export function periodBounds(period,now) {
  if (typeof period==="object") return period
  const to=now.length===10?now:day(now)
  const end=Date.parse(to)
  let from=to
  if (period==="month") from=to.slice(0,7)+"-01"
  else if (period==="year") from=to.slice(0,4)+"-01-01"
  else if (period!=="today") {
    const ago=period==="week"?(new Date(end).getUTCDay()+6)%7:Number(period)-1
    from=new Date(end-ago*86400000).toISOString().slice(0,10)
  }
  return {from,to}
}

// Allocate ticket net receipts by cumulative list price. The final line carries any residual centimes.
export function rankDishes(rows) {
  const entries=new Map()
  let excluded=0
  for (const {receipt,costs,cash,cost} of rows) {
    if (!costs && receipt.items.length>1) {excluded++;continue}
    const gross=receipt.items.reduce((n,p)=>n+p.unitPrice*p.quantity,0)
    let running=0,allocated=0
    receipt.items.forEach(({sku,quantity,name,unitPrice},i)=>{
      running+=quantity*unitPrice
      const share=gross?Number(BigInt(cash)*BigInt(running)/BigInt(gross)):0
      const item=entries.get(sku)??{sku,name,quantity:0,margin:0}
      item.quantity+=quantity
      item.margin+=share-allocated-(costs?.[i]??cost)
      allocated=share
      entries.set(sku,item)
    })
  }
  return {ranking:[...entries.values()].sort((a,b)=>b.margin-a.margin),excluded}
}

export function series(tickets,period,now,spending=[]) {
  const {from,to}=periodBounds(period,now)
  const start=Date.parse(from),count=(Date.parse(to)-start)/86400000+1
  const hourly=from===to
  const days=Array.from({length:hourly?24:count},(_,i)=>({
    day:hourly?String(i).padStart(2,"0")+":00":new Date(start+i*86400000).toISOString().slice(0,10),cash:0,margin:0
  }))
  const calendar=new Map(days.map(item=>[item.day,item]))
  const expenses=spending.reduce((n,e)=>{
    const at=e.local?.slice(0,10)??day(e.at)
    return at>=from && at<=to?n+e.value:n
  },0)
  const products=new Map(),rows=[]
  for (const ticket of tickets) {
    const at=ticket.local?.slice(0,10)??day(ticket.at)
    if (at<from || at>to) continue
    const point=calendar.get(hourly?(ticket.local?.slice(11,13)??hour.format(new Date(ticket.at)))+":00":at)
    if (!point) continue
    rows.push(ticket)
    point.cash+=ticket.cash
    point.margin+=ticket.margin
    for (const {name,quantity,sku} of ticket.receipt.items) {
      const product=products.get(sku)??{name,quantity:0}
      product.quantity+=quantity
      products.set(sku,product)
    }
  }
  const mix=[...products.values()].sort((a,b)=>b.quantity-a.quantity)
  if (mix.length>5) {
    const rest=mix.splice(4)
    mix.push({name:tr("Autres"),quantity:rest.reduce((sum,item)=>sum+item.quantity,0)})
  }
  return {days,mix,rows,expenses,from,to}
}

const palette=["#08735b","#f2aa34","#8470d3","#ed795e","#72b7b9"]
const shortDate=iso=>iso.includes(":")?iso:new Date(iso).toLocaleDateString(locale,{day:"numeric",month:"short",timeZone:"UTC"})
export function charts(document) {
  const get=id=>document.getElementById(id)
  const controls=[...document.querySelectorAll("[data-period]")]
  let active=[],key
  function destroy() {
    for (const chart of active) chart.destroy()
    active=[]
  }
  function draw({days,mix,rows}) {
    const fingerprint=JSON.stringify([days,mix,document.documentElement.lang,document.documentElement.dataset.theme])
    if (key===fingerprint) return
    key=fingerprint
    destroy()
    get("chartArea").hidden=!rows.length
    get("chartEmpty").hidden=!!rows.length
    if (!rows.length) return
    get("chartTable").replaceChildren(...days.map(point=>{
      const tr=document.createElement("tr")
      for (const text of [shortDate(point.day),(point.cash/100).toFixed(2),(point.margin/100).toFixed(2)]) {
        const td=document.createElement("td")
        td.textContent=text
        tr.append(td)
      }
      return tr
    }))
    get("unitCount").textContent=mix.reduce((n,item)=>n+item.quantity,0)
    get("mixList").replaceChildren(...mix.map(({name,quantity},i)=>{
      const li=document.createElement("li")
      const dot=document.createElement("i")
      dot.style.backgroundColor=palette[i]
      const count=document.createElement("b")
      count.textContent=quantity
      li.append(dot,document.createTextNode(name),count)
      return li
    }))
    if (!globalThis.Chart) {
      get("chartData").open=true
      return
    }
    const options={responsive:true,maintainAspectRatio:false,animation:false,
      plugins:{legend:{display:false},tooltip:{padding:12,cornerRadius:9,backgroundColor:"#133e34"}}}
    const dataset=(label,field,color,fill)=>({
      label,data:days.map(item=>item[field]/100),borderColor:color,
      backgroundColor:fill?context=>{
        const {ctx,chartArea}=context.chart
        if (!chartArea) return "transparent"
        const gradient=ctx.createLinearGradient(0,chartArea.top,0,chartArea.bottom)
        gradient.addColorStop(0,"#1aa77942")
        gradient.addColorStop(1,"#1aa77902")
        return gradient
      }:color,fill,borderWidth:2.6,cubicInterpolationMode:"monotone",pointRadius:days.length>7?0:3,
      pointBackgroundColor:color,pointHoverRadius:5
    })
    const ticks={color:document.documentElement.dataset.theme==="dark"?"#c5dcd2":"#53695e",font:{family:"Manrope",size:11}}
    active.push(new Chart(get("trend"),{
      type:"line",data:{labels:days.map(d=>shortDate(d.day)),datasets:[
        dataset(tr("Ventes nettes (MAD)"),"cash",palette[0],true),dataset(tr("Marge brute (MAD)"),"margin","#eb9620",false)]},
      options:{...options,interaction:{mode:"index",intersect:false},
        scales:{y:{beginAtZero:true,border:{display:false},grid:{color:"#e9eeeb"},ticks:{...ticks,maxTicksLimit:6}},
          x:{grid:{display:false},border:{display:false},ticks:{...ticks,maxRotation:0,maxTicksLimit:7}}}}
    }))
    active.push(new Chart(get("mix"),{
      type:"doughnut",data:{labels:mix.map(item=>item.name),datasets:[{
        data:mix.map(item=>item.quantity),backgroundColor:palette,borderColor:"white",borderWidth:3,borderRadius:4
      }]},options:{...options,cutout:"74%"}
    }))
  }
  return {draw,destroy,controls}
}
