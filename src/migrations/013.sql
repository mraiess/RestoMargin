-- Existing recipes and the dedicated inventory demo retain their exact counts.
ALTER TABLE product_meta ADD COLUMN tracked INTEGER NOT NULL DEFAULT 1 CHECK(tracked IN (0,1));
ALTER TABLE product_meta ADD COLUMN available INTEGER NOT NULL DEFAULT 1 CHECK(available IN (0,1));
