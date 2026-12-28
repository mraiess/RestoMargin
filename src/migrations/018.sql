CREATE TABLE ingredients(
  tenant TEXT, name TEXT, unit TEXT NOT NULL CHECK(unit IN ('g','ml','pc')),
  units INTEGER NOT NULL CHECK(units>=0),
  version INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(tenant,name), FOREIGN KEY(tenant) REFERENCES tenants
) STRICT;
CREATE TABLE dish_ingredients(
  tenant TEXT, sku TEXT, name TEXT, amount INTEGER NOT NULL CHECK(amount>0),
  PRIMARY KEY(tenant,sku,name), FOREIGN KEY(tenant,sku) REFERENCES menu,
  FOREIGN KEY(tenant,name) REFERENCES ingredients
) STRICT;
CREATE INDEX recipe_uses ON dish_ingredients(tenant,name);
-- Preserve the load-based range at payment for a later comparison with readiness.
ALTER TABLE kitchen ADD COLUMN forecast TEXT CHECK(forecast IS NULL OR json_valid(forecast));
