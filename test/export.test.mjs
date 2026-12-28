import test from "node:test"
import assert from "node:assert/strict"
import {filterTickets,summarize,csv} from "../web/export.mjs"

test("Casablanca calendar, whole-ticket reconciliation and spreadsheet safety",()=>{
  const ticket={at:"2026-12-01T23:30:00.000Z",operator:' =SUM(1,2)"',cash:5000,margin:3000,cost:2000,
    receipt:{ticketId:"-123",total:5500,items:[{sku:"A",name:"Tacos"},{sku:"B",name:"Eau"}]}}
  const rows=[ticket,{...ticket,at:"2026-11-30T11:00:00.000Z"}]
  const filtered=filterTickets(rows,"TAC","2026-12-02","2026-12-02")
  assert.deepEqual(filtered,[ticket])
  assert.deepEqual(filterTickets(rows,"Pizza","",""),[])
  assert.deepEqual(summarize(filtered),{sales:5500,cash:5000,cost:2000,margin:3000,refunds:500})
  const data=csv(filtered)
  assert.match(data,/"' =SUM\(1,2\)"""/)
  assert.match(data,/"'-123"/)
  assert.match(data,/50\.00/)
  assert.equal(data.split("\r\n").length,2)
})

test("manager order number search is exact and exports the Casablanca payment time",()=>{
  const row={at:"2026-12-01T23:30:00.000Z",local:"2026-12-02T00:30",operator:"Cashier",cash:5000,margin:3000,cost:2000,
    receipt:{number:1,ticketId:"T1",total:5000,items:[{sku:"A",name:"Tacos"}]}}
  const other={...row,receipt:{...row.receipt,number:10}}
  assert.deepEqual(filterTickets([other,row]," #1 ","",""),[row])
  assert.match(csv([row]),/,1,00:30$/)
})
