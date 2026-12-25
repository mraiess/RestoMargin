import type {DatabaseSync} from "node:sqlite"
export const session = {tenant:"a",user:"clerk"}
export const order = {ticketId:"t1",lines:[{sku:"T",quantity:1}],tender:5000}
export function seed(db:DatabaseSync) {
  db.exec(`
    INSERT INTO tenants VALUES ('a'),('b');
    INSERT INTO users VALUES ('a','clerk','cashier'),('b','clerk','cashier'),('a','boss','owner');
    INSERT INTO menu VALUES ('a','T','Tacos',3500,1450,1),('b','T','Tacos',2000,1100,1);
  `)
}
