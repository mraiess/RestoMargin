import test from "node:test"
import assert from "node:assert/strict"
import {bridge,classify,previous} from "../web/insight.mjs"

const order=(sku,n,price,cost,discount=0,refund=0)=>({receipt:{items:[{sku,name:sku,unitPrice:price,quantity:n}],discount,total:n*price-discount},
  cash:n*price-discount-refund,cost:n*cost,costs:[n*cost],margin:n*(price-cost)-discount-refund})
test("bridge reconciles all effects including new items and partial refunds",()=>{
  const before=[order("A",2,2000,800),order("B",1,1000,400)]
  const after=[order("A",1,2300,900,100,200),order("C",3,1100,400)]
  assert.deepEqual(bridge(before,after),{volume:1000,mix:-700,price:300,cost:-100,discount:-100,refund:-200})
  assert.deepEqual(previous("2026-01-01","2026-01-07"),{from:"2025-12-25",to:"2025-12-31"})
  const legacy={...after[0],costs:undefined}
  const delta=bridge(before,[legacy])
  assert.equal(Object.values(delta).reduce((a,b)=>a+b,0),legacy.margin-3000)
})
test("engineering uses allocated margin per unit and quantities",()=>{
  const rows=[order("A",8,1800,100),order("B",1,1400,500),order("C",1,2500,300)]
  assert.deepEqual(classify(rows).map(p=>[p.sku,p.group]),[["A",0],["C",1],["B",3]])
})

import {promotion,historyFor} from "../web/promotion.mjs"
test("offer accounts for existing sides, shared caps, centime floor and realistic demand",()=>{
  const p=(price,n,cap)=>promotion(3500,1400,450,price,40,10,n,cap)
  const a=p(4500,12,16)
  assert.deepEqual([a.sales,a.margin,a.floor,a.extra,a.needed],[2000,-700,4544,6,8])
  assert.equal(p(4600,12,16).margin,900)
  assert.equal(p(4500,12,18).margin,400)
  assert.equal(p(3500,12,16).needed,null)
  assert.equal(p(4500,12,0).floor,null)
  const r=order("T",2,3500,1450)
  r.receipt.items.push({sku:"F",quantity:1,unitPrice:1400})
  assert.deepEqual(historyFor([r,{...r,events:[{kind:"cancel"}]}],"T","F"),[2,1])
})

import {timeline} from "../web/replay.mjs"
test("replay orders delayed preparation, payment and reversal by occurrence",()=>{
  const at="2026-12-01T11:00:00Z"
  const replay=timeline([{at,local:"2026-12-01T12:00",receipt:{ticketId:"A",total:8900,number:8},operator:"T",
    events:[{at:"2026-12-02T03:00:00Z",local:"2026-12-02T04:00",kind:"refund",value:200}]}],
    [{at:"2026-12-01T11:15:00Z",kind:"kitchen",stage:2,id:"A",action:"advance"}])
  assert.deepEqual(replay.map(r=>r.kind),["sale","kitchen","refund"])
  assert.equal(replay[1].minutes,15)
  assert.equal(replay[2].value,200)
})

import {accuracy} from "../web/performance.mjs"
test("wait review excludes gaps and cancellations and compares actual prep with the payment estimate",()=>{
  const at="2026-01-01T09:00:00Z"
  const sale={at,forecast:{low:6,high:9},ready:"2026-01-01T09:07:30Z"}
  assert.deepEqual(accuracy([sale,{...sale,stage:4},{...sale,ready:null},{...sale,forecast:null},
    {...sale,ready:"2026-01-01T09:11:00Z"}]),{total:2,inRange:1,late:1})
})
