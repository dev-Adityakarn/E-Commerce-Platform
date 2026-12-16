CREATE TABLE exchange_quote(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),line_id uuid NOT NULL,ordinal int NOT NULL,parcel uuid NOT NULL,
 seller_id text NOT NULL,offer_id text NOT NULL,variant_id text NOT NULL REFERENCES variant,label text NOT NULL,
 paid int NOT NULL CHECK(paid>0),price int NOT NULL CHECK(price>0),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(parcel,line_id,ordinal) REFERENCES package_unit(package_id,line_id,ordinal),
 FOREIGN KEY(offer_id,seller_id) REFERENCES offer(id,seller_id));
CREATE TABLE exchange_decision(quote_id uuid PRIMARY KEY REFERENCES exchange_quote,state text NOT NULL CHECK(state IN('Accepted','Declined','Payment failed','Superseded')),at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TRIGGER quote_frozen BEFORE UPDATE OR DELETE OR TRUNCATE ON exchange_quote FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
CREATE TRIGGER decision_frozen BEFORE UPDATE OR DELETE OR TRUNCATE ON exchange_decision FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
CREATE INDEX exchange_unit_history ON exchange_quote(line_id,ordinal,created_at DESC);
ALTER TABLE replacement_event DROP CONSTRAINT replacement_event_check,
 ADD CHECK(step=4 OR ((step IN(1,6))=(actor IS NULL)));
ALTER TABLE fixture_event DROP CONSTRAINT fixture_event_check, ADD CHECK(
 (kind='payment' AND seller_id IS NULL AND units IS NULL) OR
 (kind='refund' AND seller_id IS NOT NULL AND units IS NOT NULL AND units>0) OR
 (kind IN('payout','period_close','recovery_offset','exchange_collection','exchange_refund') AND seller_id IS NOT NULL AND units IS NULL));
CREATE VIEW compatible_exchange_offer AS
 SELECT l.id line_id,o.id offer_id,o.variant_id,o.seller_id,concat_ws(' · ',v.colour,CASE WHEN v.capacity_ml IS NOT NULL THEN v.capacity_ml||' ml' END) label,o.price_paise price
 FROM purchase_line l JOIN offer original ON original.id=l.offer_id JOIN variant purchased ON purchased.id=original.variant_id
 JOIN variant v ON v.product_id=purchased.product_id AND v.id<>purchased.id JOIN purchasable_offer o ON o.variant_id=v.id AND o.condition=original.condition AND o.seller_id=original.seller_id;
