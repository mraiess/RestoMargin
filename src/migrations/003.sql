-- One ordered stream for append-only records. Inserts share the sale transaction.
CREATE TABLE origin(id TEXT PRIMARY KEY) STRICT;
INSERT INTO origin VALUES (hex(randomblob(16)));
CREATE TABLE sync_state(
  tenant TEXT PRIMARY KEY REFERENCES tenants, origin TEXT NOT NULL,
  cursor INTEGER NOT NULL, synced_at TEXT NOT NULL
) STRICT;
CREATE TABLE stream(
  seq INTEGER PRIMARY KEY, tenant TEXT NOT NULL REFERENCES tenants,
  kind TEXT NOT NULL CHECK(kind IN ('ticket','audit','cash')), id TEXT NOT NULL,
  UNIQUE(tenant,kind,id)
) STRICT;
CREATE INDEX stream_pending ON stream(tenant,seq);
INSERT INTO stream(tenant,kind,id) SELECT tenant,'ticket',id FROM tickets;
INSERT INTO stream(tenant,kind,id) SELECT tenant,'audit',id FROM audit;
INSERT INTO stream(tenant,kind,id) SELECT tenant,'cash',movement FROM cash;
CREATE TRIGGER publish_ticket AFTER INSERT ON tickets BEGIN
  INSERT INTO stream(tenant,kind,id) VALUES (NEW.tenant,'ticket',NEW.id);
END;
CREATE TRIGGER publish_audit AFTER INSERT ON audit BEGIN
  INSERT INTO stream(tenant,kind,id) VALUES (NEW.tenant,'audit',NEW.id);
END;
CREATE TRIGGER publish_cash AFTER INSERT ON cash BEGIN
  INSERT INTO stream(tenant,kind,id) VALUES (NEW.tenant,'cash',NEW.movement);
END;
