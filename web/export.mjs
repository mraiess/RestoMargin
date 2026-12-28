import {tr} from "./language.mjs"
const calendar=new Intl.DateTimeFormat("en-CA",{
  timeZone:"Africa/Casablanca",year:"numeric",month:"2-digit",day:"2-digit"
})
export function day(iso) {
  const parts=Object.fromEntries(calendar.formatToParts(new Date(iso)).map(p=>[p.type,p.value]))
  return [parts.year,parts.month,parts.day].join("-")
}

// A product filter selects whole tickets. Discounts and refunds have no per-item allocation.
export function filterTickets(rows,query,from,to) {
  const needle=query.toLowerCase().trim()
  return rows.filter(({at,local,operator,receipt})=>{
    const date=local?.slice(0,10)??day(at)
    if ((from && date<from) || (to && date>to)) return false
    if (/^#\d+$/.test(needle)) return "#"+receipt.number===needle
    return [operator,receipt.ticketId,...receipt.items.flatMap(line=>[line.sku,line.name])]
      .some(value=>value.toLowerCase().includes(needle))
  })
}
export function summarize(rows) {
  const totals={sales:0,cash:0,cost:0,margin:0,refunds:0}
  for (const row of rows) {
    totals.sales+=row.receipt.total
    totals.cash+=row.cash
    totals.cost+=row.cost
    totals.margin+=row.margin
    totals.refunds+=row.receipt.total-row.cash
  }
  return totals
}
function field(value) {
  const safe=/^\s*[=+@-]|^[\r\n\t]/.test(value) ? "'"+value : value
  return '"'+safe.replaceAll('"','""')+'"'
}
export function csv(rows) {
  const header=tr("Ticket,Date Casablanca,Instant UTC,Caissier,Ventes MAD,Remboursements MAD,Ventes nettes MAD,Coût MAD,Marge brute MAD,Commande,Heure Casablanca")
  return [header,...rows.map(({at,local,operator,receipt,cash,cost,margin})=>[
    field(receipt.ticketId),local?.slice(0,10)??day(at),at,field(operator),
    ...[receipt.total,receipt.total-cash,cash,cost,margin].map(n=>(n/100).toFixed(2)),
    receipt.number??"",local?.slice(11,16)??""
  ].join(","))].join("\r\n")
}

export function download(rows,document) {
  const link=document.createElement("a")
  link.href=URL.createObjectURL(new Blob(["\ufeff",csv(rows)],{type:"text/csv;charset=utf-8"}))
  link.download="restomargin-tickets.csv"
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
