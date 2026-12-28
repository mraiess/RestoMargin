CREATE TABLE order_numbers(
  tenant TEXT PRIMARY KEY REFERENCES tenants, last INTEGER NOT NULL CHECK(last>0)
) STRICT;
CREATE TABLE order_queue(
  tenant TEXT, id TEXT, operator TEXT NOT NULL, number INTEGER NOT NULL,
  at TEXT NOT NULL, version INTEGER NOT NULL, draft TEXT NOT NULL CHECK(json_valid(draft)),
  PRIMARY KEY(tenant,id), UNIQUE(tenant,number), FOREIGN KEY(tenant,operator) REFERENCES users
) STRICT;
