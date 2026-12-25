CREATE TABLE changes(
  seq INTEGER PRIMARY KEY, tenant TEXT NOT NULL, operator TEXT NOT NULL, at TEXT NOT NULL,
  kind TEXT NOT NULL, reference TEXT NOT NULL, reason TEXT NOT NULL, details TEXT NOT NULL,
  FOREIGN KEY(tenant,operator) REFERENCES users
) STRICT;
CREATE INDEX changes_by_restaurant ON changes(tenant,kind,reference,seq);
