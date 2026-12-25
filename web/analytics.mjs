import {day} from "./export.mjs"

export function series(tickets,period,now) {
  const end=Date.parse(day(now))
  const days=Array.from({length:period},(_,i)=>({
    day:new Date(end-(period-1-i)*86400000).toISOString().slice(0,10),cash:0,margin:0
  }))
  const calendar=new Map(days.map(item=>[item.day,item]))
  const products=new Map(),rows=[]
  for (const ticket of tickets) {
    const point=calendar.get(day(ticket.at))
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
    mix.push({name:"Autres",quantity:rest.reduce((sum,item)=>sum+item.quantity,0)})
  }
  return {days,mix,rows}
}

const palette=["#08735b","#f2aa34","#8470d3","#ed795e","#72b7b9"]
const shortDate=iso=>new Date(iso).toLocaleDateString("fr-FR",{day:"numeric",month:"short",timeZone:"UTC"})
export function charts(document) {
  const get=id=>document.getElementById(id)
  const controls=[...document.querySelectorAll("[data-period]")]
  let active=[],key
  function destroy() {
    for (const chart of active) chart.destroy()
    active=[]
  }
  function draw({days,mix,rows}) {
    const fingerprint=JSON.stringify([days,mix])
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
    const ticks={color:"#63746e",font:{family:"Manrope",size:11}}
    active.push(new Chart(get("trend"),{
      type:"line",data:{labels:days.map(d=>shortDate(d.day)),datasets:[
        dataset("Ventes nettes (MAD)","cash",palette[0],true),dataset("Marge brute (MAD)","margin","#eb9620",false)]},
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
