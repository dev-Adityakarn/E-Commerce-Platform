-- Price cohorts are separate purchase lines. Each ordinal inherits exactly one
-- unit of the original invoiced net item price and per-unit freight.
CREATE TABLE unit_allocation(line_id uuid REFERENCES purchase_line,ordinal int CHECK(ordinal>0),
 item_paise int NOT NULL CHECK(item_paise>0),freight_paise int NOT NULL CHECK(freight_paise>=0),
 amount bigint GENERATED ALWAYS AS (item_paise::bigint+freight_paise) STORED,
 PRIMARY KEY(line_id,ordinal),UNIQUE(line_id,ordinal,amount));
CREATE FUNCTION allocate_invoice_units(items jsonb) RETURNS void LANGUAGE sql AS $$
 INSERT INTO unit_allocation(line_id,ordinal,item_paise,freight_paise)
 SELECT (i->>'id')::uuid,n,(i->>'price_paise')::int,(i->>'shipping_paise')::int
 FROM jsonb_array_elements(items) i CROSS JOIN LATERAL generate_series(1,(i->>'units')::int)n
$$;
SELECT allocate_invoice_units(items) FROM invoice_document;
CREATE FUNCTION allocate_new_invoice_units() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN PERFORM allocate_invoice_units(NEW.items); RETURN NEW; END $$;
CREATE TRIGGER allocate_units AFTER INSERT ON invoice_document FOR EACH ROW EXECUTE FUNCTION allocate_new_invoice_units();
CREATE TRIGGER allocation_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON unit_allocation FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
ALTER TABLE returned_unit ADD FOREIGN KEY(line_id,ordinal) REFERENCES unit_allocation;
ALTER TABLE return_refund ADD COLUMN ordinal int;
UPDATE return_refund SET ordinal=previous+1;
ALTER TABLE return_refund DROP CONSTRAINT return_refund_pkey,ALTER ordinal SET NOT NULL,
 ADD PRIMARY KEY(line_id,ordinal),ADD FOREIGN KEY(line_id,ordinal) REFERENCES returned_unit,
 ALTER previous DROP NOT NULL,ADD UNIQUE(line_id,previous);
CREATE TABLE unit_redemption(line_id uuid,ordinal int,amount bigint NOT NULL,credit_id uuid NOT NULL UNIQUE REFERENCES credit_document,
 PRIMARY KEY(line_id,ordinal),FOREIGN KEY(line_id,ordinal,amount) REFERENCES unit_allocation(line_id,ordinal,amount));
INSERT INTO unit_redemption SELECT (item->>'id')::uuid,split_part(event_key,':',3)::int+1,total_paise,id FROM credit_document;
UPDATE return_refund f SET state='Refunded' WHERE EXISTS(SELECT FROM unit_redemption r WHERE (r.line_id,r.ordinal)=(f.line_id,f.ordinal));
UPDATE return_refund SET previous=NULL WHERE state='Pending';
CREATE FUNCTION bind_unit_credit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE line uuid:=(NEW.item->>'id')::uuid; unit_number int;
BEGIN
 SELECT ordinal INTO unit_number FROM return_refund WHERE line_id=line AND previous=split_part(NEW.event_key,':',3)::int;
 IF unit_number IS NULL THEN
 SELECT a.ordinal INTO STRICT unit_number FROM unit_allocation a
 WHERE a.line_id=line AND NOT EXISTS(SELECT FROM unit_redemption r WHERE (r.line_id,r.ordinal)=(a.line_id,a.ordinal))
 AND NOT EXISTS(SELECT FROM return_refund f WHERE (f.line_id,f.ordinal)=(a.line_id,a.ordinal))
 ORDER BY a.ordinal LIMIT 1;
 END IF;
 INSERT INTO unit_redemption VALUES(line,unit_number,NEW.total_paise,NEW.id);
 RETURN NEW;
END $$;
CREATE TRIGGER credit_to_unit AFTER INSERT ON credit_document FOR EACH ROW EXECUTE FUNCTION bind_unit_credit();
CREATE TRIGGER redemption_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON unit_redemption FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
