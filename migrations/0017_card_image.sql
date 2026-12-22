-- The picture at the top of the product cards (lineup and collection pages): its own choice, separate from the primary photo. NULL = the primary photo.
ALTER TABLE products ADD COLUMN card_src TEXT;
ALTER TABLE products ADD COLUMN card_fit TEXT NOT NULL DEFAULT 'cover' CHECK (card_fit IN ('cover','contain'));
ALTER TABLE products ADD COLUMN card_focal_x INTEGER NOT NULL DEFAULT 50 CHECK (card_focal_x BETWEEN 0 AND 100);
ALTER TABLE products ADD COLUMN card_focal_y INTEGER NOT NULL DEFAULT 50 CHECK (card_focal_y BETWEEN 0 AND 100);
