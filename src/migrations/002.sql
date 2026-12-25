CREATE TABLE audit(
  tenant TEXT, id TEXT, ticket TEXT, operator TEXT NOT NULL,
  event TEXT NOT NULL CHECK(json_valid(event)),
  PRIMARY KEY(tenant,id), FOREIGN KEY(tenant,ticket) REFERENCES tickets,
  FOREIGN KEY(tenant,operator) REFERENCES users
) STRICT;
CREATE INDEX audit_ticket ON audit(tenant,ticket);
