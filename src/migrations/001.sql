CREATE TABLE tenants(id TEXT PRIMARY KEY) STRICT;
CREATE TABLE users(
  tenant TEXT REFERENCES tenants, id TEXT, role TEXT NOT NULL CHECK(role IN ('cashier','owner')),
  PRIMARY KEY(tenant,id)
) STRICT;
CREATE TABLE menu(
  tenant TEXT REFERENCES tenants, sku TEXT, name TEXT NOT NULL,
  price INTEGER NOT NULL CHECK(price>=0), cost INTEGER NOT NULL CHECK(cost>=0),
  stock INTEGER NOT NULL CHECK(stock>=0), PRIMARY KEY(tenant,sku)
) STRICT;
CREATE TABLE tickets(
  tenant TEXT, id TEXT, operator TEXT NOT NULL, at TEXT NOT NULL,
  snapshot TEXT NOT NULL CHECK(json_valid(snapshot)), cost INTEGER NOT NULL CHECK(cost>=0),
  PRIMARY KEY(tenant,id), FOREIGN KEY(tenant,operator) REFERENCES users
) STRICT;
CREATE TABLE cash(
  tenant TEXT, ticket TEXT NOT NULL, movement TEXT, delta INTEGER NOT NULL,
  PRIMARY KEY(tenant,movement), FOREIGN KEY(tenant,ticket) REFERENCES tickets
) STRICT;
