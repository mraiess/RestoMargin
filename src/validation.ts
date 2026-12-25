import {amount} from "./sale.ts"

export function fields(input:unknown,keys:string[]) {
  if (!input || typeof input!=="object" || Array.isArray(input) ||
      Object.keys(input).some(key=>!keys.includes(key))) throw Error("Invalid fields")
  return input as Record<string,unknown>
}
export function text(value:unknown) {
  if (typeof value!=="string" || !value.trim() || value.length>256 || Array.from(value).some(char=>char.charCodeAt(0)<32)) {
    throw Error("Invalid text")
  }
  return value
}
export function cents(value:unknown) {
  if (typeof value!=="number") throw Error("Invalid number")
  return amount(value)
}
export function reply(data:unknown,status=200) {
  return Response.json(data,{status,headers:{"Cache-Control":"no-store"}})
}
