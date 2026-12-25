import {cashSale} from "../src/sale.ts"
const menu = new Map([["T01", {name:"Tacos poulet", price:3500, cost:1450, stock:2}]])
const sale = cashSale(menu, [{sku:"T01",quantity:2}],10000)
const mad = (n:number) => (n/100).toFixed(2) + " MAD"
console.log("Caisse • 2 × Tacos poulet", mad(sale.receipt.total), " | Rendu", mad(sale.receipt.change))
console.log("Owner demo • Purchase cost",mad(sale.internal.cost)," | Gross margin",mad(sale.internal.grossMargin))
console.log("Remaining stock",sale.catalog.get("T01")?.stock)
try { cashSale(sale.catalog,[{sku:"T01",quantity:1}],3500) }
catch (error) { console.log("Next sale blocked •", error instanceof Error ? error.message : String(error)) }
