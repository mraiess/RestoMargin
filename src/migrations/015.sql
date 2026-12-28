-- A separate fulfillment record starts at payment. Never reopen historical sales on upgrade.
CREATE TABLE kitchen(
  tenant TEXT NOT NULL,ticket TEXT NOT NULL,number INTEGER NOT NULL,
  stage INTEGER NOT NULL DEFAULT 0 CHECK(stage BETWEEN 0 AND 4),
  version INTEGER NOT NULL DEFAULT 1,done TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(done)),
  tracking TEXT NOT NULL UNIQUE,expires INTEGER NOT NULL,started TEXT,ready TEXT,collected TEXT,
  PRIMARY KEY(tenant,number), UNIQUE(tenant,ticket), FOREIGN KEY(tenant,ticket) REFERENCES tickets
) STRICT;
CREATE INDEX kitchen_active ON kitchen(tenant,stage,number);
