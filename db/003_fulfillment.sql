CREATE TABLE staff_account (
 id text PRIMARY KEY, role text NOT NULL CHECK (role IN ('operator','seller','admin')),
 seller_id text REFERENCES seller, enabled boolean NOT NULL DEFAULT true,
 CHECK ((role='admin')=(seller_id IS NULL))
);
INSERT INTO staff_account(id,role,seller_id) VALUES ('store-ops','operator','folio'),('paper-team','seller','paper'),('bind-team','seller','bind'),('platform-admin','admin',NULL);
CREATE TABLE staff_grant (digest text PRIMARY KEY,account_id text NOT NULL REFERENCES staff_account,expires timestamptz NOT NULL);
ALTER TABLE seller_order ADD COLUMN invoice_no bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 ADD COLUMN stage text NOT NULL DEFAULT 'Reserved' CHECK(stage IN ('Reserved','Packed','Dispatched','Delivered'));
