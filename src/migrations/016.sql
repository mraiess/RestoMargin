CREATE TABLE combo_parts(
  tenant TEXT, combo TEXT, sku TEXT, quantity INTEGER NOT NULL CHECK(quantity>0),
  PRIMARY KEY(tenant,combo,sku), CHECK(combo<>sku),
  FOREIGN KEY(tenant,combo) REFERENCES menu, FOREIGN KEY(tenant,sku) REFERENCES menu
) STRICT;
CREATE INDEX component ON combo_parts(tenant,sku);
-- Changes in a component invalidate stale combo quotes, including its menu availability.
CREATE TRIGGER component_revision AFTER UPDATE ON menu BEGIN
  UPDATE product_meta SET version=version+1 WHERE tenant=NEW.tenant
    AND sku IN (SELECT combo FROM combo_parts WHERE tenant=NEW.tenant AND sku=NEW.sku);
END;
