-- Provisioning is an operator action, never a sale, expense or restaurant user.
CREATE TABLE subscription_events(
  tenant TEXT NOT NULL REFERENCES restaurants, revision INTEGER NOT NULL CHECK(revision>0),
  id TEXT NOT NULL, at TEXT NOT NULL, operator TEXT NOT NULL, reason TEXT NOT NULL,
  plan TEXT NOT NULL, staff INTEGER NOT NULL CHECK(staff>=0), products INTEGER NOT NULL CHECK(products>=0),
  PRIMARY KEY(tenant,revision), UNIQUE(tenant,id)
) STRICT;
CREATE TRIGGER subscription_no_update BEFORE UPDATE ON subscription_events
BEGIN SELECT RAISE(ABORT,'Immutable subscription event'); END;
CREATE TRIGGER subscription_no_delete BEFORE DELETE ON subscription_events
BEGIN SELECT RAISE(ABORT,'Immutable subscription event'); END;
CREATE UNIQUE INDEX shift_event_id ON changes(tenant,reference) WHERE kind='shift';
CREATE INDEX shift_history ON changes(tenant,seq) WHERE kind='shift';
