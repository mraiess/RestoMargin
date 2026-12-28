import test from "node:test"
import assert from "node:assert/strict"
import {openStore,sell} from "../src/store.ts"
import {saveProduct,menu} from "../src/catalog.ts"
import {ingredient,recipe,inventory} from "../src/ingredients.ts"
import {seed,session} from "./fixtures.ts"
import {tickets} from "../src/report.ts"

test("recipes preserve fixed dish costs, shared ingredient consumption, combo demand, stale refill and immutable payment",t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  seed(db)
  const owner={tenant:"a",user:"boss"}
  const raw={name:"Cheese",unit:"g",units:100,version:0,mode:"set",reason:"Opening"}
  assert.throws(()=>ingredient(db,session,raw),/Forbidden/)
  ingredient(db,owner,raw)
  const parts=[{name:"Cheese",amount:40}]
  assert.throws(()=>recipe(db,owner,{sku:"T",version:1,derived:true,parts}),/Invalid fields/)
  recipe(db,owner,{sku:"T",version:1,parts})
  const base={name:"Bread",sku:"B",category:"Sides",price:900,stock:null,cost:300,version:0,reason:"Test"}
  saveProduct(db,owner,base)
  recipe(db,owner,{sku:"B",version:1,parts})
  saveProduct(db,owner,{...base,name:"Combo",sku:"C",price:4200,parts:[{sku:"T",quantity:1},{sku:"B",quantity:1}]})
  const sale={ticketId:"one",lines:[{sku:"C",quantity:1}],tender:5000}
  assert.throws(()=>sell(db,session,{...sale,lines:[...sale.lines,{sku:"B",quantity:1}],tender:6000}),/Insufficient/)
  assert.equal(inventory(db,owner).items[0].units,100)
  const paid=sell(db,session,sale)
  assert.deepEqual(sell(db,session,sale),paid)
  assert.equal(inventory(db,owner).items[0].units,20)
  assert.equal(tickets(db,owner)[0].cost,1750)
  assert.doesNotMatch(JSON.stringify(menu(db,"a")),/Cheese|cost|derived/)
  assert.deepEqual(menu(db,"a").map(p=>p.stock),[0,0,0])
  const refill={...raw,mode:"add",version:2,units:40}
  ingredient(db,owner,refill)
  assert.throws(()=>ingredient(db,owner,refill),/conflict/)
  assert.equal(inventory(db,owner).items[0].units,60)
  assert.equal(db.prepare("SELECT cost FROM menu WHERE tenant='a' AND sku='T'").get()!.cost,1450)
  assert.equal(tickets(db,owner)[0].cost,1750)
  assert.equal(menu(db,"b")[0].stock,1)
})

import {configure,suggest,settings} from "../src/preferences.ts"
test("owner branding, scoped suggestions, duplicate prevention and sold-out sides",t=>{
  const db=openStore(":memory:")
  t.after(()=>db.close())
  seed(db)
  const owner={tenant:"a",user:"boss"}
  const p={name:"Drink",sku:"D",category:"Drinks",price:800,stock:1,cost:200,version:0,reason:"Test"}
  saveProduct(db,owner,p)
  const input={version:0,accent:"berry",logo:"",footer:"Merci",rules:[["T","D"]]}
  assert.throws(()=>configure(db,session,input),/Forbidden/)
  assert.throws(()=>configure(db,owner,{...input,logo:"https://example.test"}),/Invalid/)
  configure(db,owner,input)
  assert.throws(()=>configure(db,owner,input),/conflict/)
  assert.equal(settings(db,"b").brand,undefined)
  assert.equal(suggest(db,"a",{lines:[["T",1]]}).sku,"D")
  assert.equal(suggest(db,"a",{lines:[["T",1],["D",1]]}).sku,null)
  sell(db,session,{ticketId:"buy",lines:[{sku:"D",quantity:1}],tender:800})
  assert.equal(suggest(db,"a",{lines:[["T",1]]}).sku,null)
})
