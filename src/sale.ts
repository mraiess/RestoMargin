// Local domain prototype. Prices and purchase costs are integer centimes.
export type Product = { name: string, price: number, cost: number, stock: number, tracked?:number, available?:number }
export type Line = { sku: string, quantity: number }
export type Operator = "cashier" | "owner"
export function allowed(role: Operator, action: string) {
  return ["cancel","refund","discount","openDrawer"].includes(action)
    ? role === "cashier" || role === "owner"
    : role === "owner" && ["editPrice","readRevenue"].includes(action)
}
export function amount(n: number) {
  if (!Number.isSafeInteger(n) || n < 0) throw Error("Invalid amount or count")
  return n
}
export function basket(lines: Line[]) {
  if (!lines.length) throw Error("Empty ticket")
  const requested = new Map<string, number>()
  for (const {sku, quantity} of lines) {
    if (typeof sku !== "string" || !sku.trim()) throw Error("Invalid SKU")
    if (!amount(quantity)) throw Error("Invalid quantity")
    requested.set(sku, amount((requested.get(sku) ?? 0) + quantity))
  }
  return requested
}
export function cashSale(catalog: ReadonlyMap<string, Product>, lines: Line[], tender: number, discount=0) {
  const requested = basket(lines)
  const next = new Map(catalog)
  let total = 0, cost = 0
  const items = []
  for (const [sku, quantity] of requested) {
    const product = catalog.get(sku)
    if (!product) throw Error("Unknown product")
    if (product.available===0) throw Error("Product conflict")
    if (product.tracked!==0) {
      if (amount(product.stock) < quantity) throw Error("Insufficient stock: " + sku)
      next.set(sku, {...product, stock: product.stock - quantity})
    }
    total = amount(total + quantity * amount(product.price))
    cost = amount(cost + quantity * amount(product.cost))
    items.push({sku, name: product.name, quantity, unitPrice: product.price})
  }
  total = amount(total - amount(discount))
  if (amount(tender) < total) throw Error("Insufficient cash")
  return {catalog: next, receipt: {items, discount, total, tender, change: tender - total},
    internal: {cost, grossMargin: total - cost, drawerIncrease: total}}
}
