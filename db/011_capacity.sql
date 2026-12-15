ALTER TABLE variant ADD COLUMN capacity_ml integer CHECK (capacity_ml BETWEEN 1 AND 1000000);
ALTER TABLE variant DROP CONSTRAINT variant_product_id_colour_key;
ALTER TABLE variant ADD UNIQUE NULLS NOT DISTINCT(product_id,colour,capacity_ml);
