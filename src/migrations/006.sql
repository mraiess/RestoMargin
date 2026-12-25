CREATE TABLE product_meta(
  tenant TEXT, sku TEXT, category TEXT NOT NULL DEFAULT '', version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(tenant,sku), FOREIGN KEY(tenant,sku) REFERENCES menu
) STRICT;
INSERT INTO product_meta(tenant,sku) SELECT tenant,sku FROM menu;
CREATE TRIGGER new_product AFTER INSERT ON menu BEGIN
  INSERT INTO product_meta(tenant,sku) VALUES (NEW.tenant,NEW.sku);
END;
CREATE TRIGGER product_revision AFTER UPDATE ON menu BEGIN
  UPDATE product_meta SET version=version+1 WHERE tenant=NEW.tenant AND sku=NEW.sku;
END;
