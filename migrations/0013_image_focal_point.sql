-- Product photos: a focal point (percent from the left and from the top, 50/50 = centre) that decides what a crop keeps wherever a picture is cut to
-- 4:5 (gallery, how-to). Existing photos stay centred.
ALTER TABLE product_images ADD COLUMN focal_x INTEGER NOT NULL DEFAULT 50 CHECK (focal_x BETWEEN 0 AND 100);
ALTER TABLE product_images ADD COLUMN focal_y INTEGER NOT NULL DEFAULT 50 CHECK (focal_y BETWEEN 0 AND 100);
