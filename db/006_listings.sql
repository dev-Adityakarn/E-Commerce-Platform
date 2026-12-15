ALTER TABLE staff_account DROP CONSTRAINT staff_account_role_check,DROP CONSTRAINT staff_account_check,
 ADD CHECK(role IN ('operator','seller','admin','employee','moderator')),
 ADD CHECK ((role IN ('admin','moderator'))=(seller_id IS NULL));
INSERT INTO staff_account(id,role,seller_id) VALUES ('catalog-editor','employee','folio'),('catalog-review','moderator',NULL);
CREATE TABLE listing_draft(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), author text NOT NULL REFERENCES staff_account,seller_id text NOT NULL REFERENCES seller,
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 100),description text NOT NULL CHECK(length(trim(description)) BETWEEN 8 AND 500),
 category text NOT NULL CHECK(category='Notebooks'), format text NOT NULL CHECK(format IN ('A5','A6')),pages int NOT NULL CHECK(pages BETWEEN 16 AND 640 AND pages%2=0),
 colour text NOT NULL CHECK(length(trim(colour)) BETWEEN 2 AND 40),price_paise int NOT NULL CHECK(price_paise BETWEEN 1 AND 10000000),quantity int NOT NULL CHECK(quantity BETWEEN 1 AND 9999),
 stage text NOT NULL DEFAULT 'Draft' CHECK(stage IN ('Draft','Submitted','Approved','Published')), reviewed_by text REFERENCES staff_account);
CREATE TABLE notebook_attributes(product_id text PRIMARY KEY REFERENCES product,format text NOT NULL CHECK(format IN ('A5','A6')), pages int NOT NULL CHECK(pages BETWEEN 16 AND 640 AND pages%2=0));
INSERT INTO notebook_attributes VALUES('field-notes','A5',192);
