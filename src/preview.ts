import {configure} from "./preferences.ts"
import {openStore,sell,record} from "./store.ts"
import {saveProduct} from "./catalog.ts"

// A temporary, synthetic restaurant per preview. All amounts pass through normal posting.
export function sampleRestaurant() {
  const db=openStore(":memory:")
  const owner={tenant:"sample",user:"owner"}
  const till={tenant:"sample",user:"clerk"}
  db.exec(`
    INSERT INTO tenants VALUES ('sample');
    INSERT INTO restaurants(tenant,name) VALUES ('sample','Snack Atlas');
    INSERT INTO users VALUES ('sample','owner','owner'),('sample','clerk','cashier');
    INSERT INTO accounts(email,tenant,id,name,salt,digest,enabled) VALUES ('owner@example.test','sample','owner','Salma','-','-',1),
      ('clerk@example.test','sample','clerk','Youssef','-','-',1);
  `)
  const products:[string,string,number,number][]=[
    ["Burger Atlas","Burgers",4200,1850],["Tacos poulet","Tacos",3500,1450],
    ["Frites maison","Accompagnements",1400,450],["Jus d’orange","Boissons",1800,620],
    ["Panini kefta","Paninis",3200,1580],["Eau minérale","Boissons",700,270]
  ]
  const orders=[]
  const counts=products.map(()=>0)
  for (let age=29;age>=0;age--) {
    const count=[13,10,14,6,9,15,8][age%7]+age%3
    for (let i=0;i<count;i++) {
      const item=(age*7+i*3+i*i)%11
      const sku=item%products.length
      const quantity=1+(i%3===0?1:0)
      counts[sku]+=quantity
      const at=new Date(Date.now()-age*86400000-(count-i)*12*60000).toISOString()
      orders.push({sku,quantity,at})
    }
  }
  products.forEach(([name,category,price,cost],i)=>{
    saveProduct(db,owner,{sku:"A0"+i,name,category,price,cost,stock:category==="Boissons"?counts[i]+(i===3?4:38):null,version:0,reason:"Stock initial"})
  })
  const setDate=db.prepare("UPDATE tickets SET at=? WHERE tenant='sample' AND id=?")
  orders.forEach(({sku,quantity,at},i)=>{
    const ticketId="AT-"+(1000+i)
    sell(db,till,{ticketId,lines:[{sku:"A0"+sku,quantity}],tender:10000})
    setDate.run(at,ticketId)
    if (i%63===0) {
      record(db,till,"r"+i,{kind:"refund",value:500,reason:"Retour partiel"},ticketId)
      db.prepare("UPDATE audit SET event=json_set(event,'$.at',?) WHERE ticket=?").run(at,ticketId)
    }
  })
  // Completed practice orders give the demo a queue history. No pickup links remain valid.
  const done=db.prepare("UPDATE kitchen SET stage=3,started=?,ready=?,collected=?,expires=0 WHERE ticket=?")
  orders.forEach(({at},i)=>{
    const stamp=(offset:number)=>new Date(Date.parse(at)+offset*60000).toISOString()
    done.run(stamp(1),stamp(6+i%5),stamp(11),"AT-"+(1000+i))
  })
  configure(db,owner,{accent:"pine",logo:"",footer:"",rules:[["A01","A02"]],version:0})
  db.exec("UPDATE product_meta SET available=0 WHERE sku='A04'")
  db.exec(`UPDATE changes SET at=(SELECT at FROM tickets WHERE id=json_extract(changes.details,'$.ticketId'))
    WHERE json_extract(details,'$.ticketId') IS NOT NULL;
    UPDATE changes SET at=(SELECT min(at) FROM tickets) WHERE json_extract(details,'$.ticketId') IS NULL`)
  return {db,owner,till}
}
