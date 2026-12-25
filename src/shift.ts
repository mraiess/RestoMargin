import {amount} from "./sale.ts"

function signed(value:number) {
  if (!Number.isSafeInteger(value)) throw Error("Invalid cash movement or balance")
  return value
}

export function reconcile(opening:number, movements:readonly number[], counted:number) {
  const expected = movements.reduce((balance,n)=>signed(balance + signed(n)),amount(opening))
  return {expected,counted:amount(counted),difference:signed(counted - expected)}
}
