ALTER TABLE quotation ADD COLUMN discount_policy text NOT NULL DEFAULT 'none'
 CHECK(discount_policy IN ('none','demo_one_percent'));
ALTER TABLE purchase_line ADD COLUMN unit_discount_paise integer NOT NULL DEFAULT 0 CHECK(unit_discount_paise>=0);
