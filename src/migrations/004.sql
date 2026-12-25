CREATE TABLE restaurants(
  tenant TEXT PRIMARY KEY REFERENCES tenants, name TEXT NOT NULL
) STRICT;
CREATE TABLE accounts(
  email TEXT PRIMARY KEY, tenant TEXT NOT NULL REFERENCES restaurants, id TEXT NOT NULL,
  name TEXT NOT NULL, salt TEXT NOT NULL, digest TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
  UNIQUE(tenant,id), FOREIGN KEY(tenant,id) REFERENCES users
) STRICT;
