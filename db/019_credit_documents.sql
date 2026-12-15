-- Demo-controlled artwork only. Existing documents retain their original wordmarks.
CREATE TABLE seller_artwork(seller_id text PRIMARY KEY REFERENCES seller, png bytea NOT NULL CHECK(octet_length(png) BETWEEN 1 AND 8192));
ALTER TABLE invoice_document ADD COLUMN logo_png bytea;
CREATE FUNCTION snapshot_invoice_artwork() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 SELECT a.png INTO NEW.logo_png FROM seller_order s JOIN seller_artwork a USING(seller_id) WHERE s.id=NEW.suborder_id;
 RETURN NEW;
END $$;
CREATE TRIGGER invoice_artwork BEFORE INSERT ON invoice_document FOR EACH ROW EXECUTE FUNCTION snapshot_invoice_artwork();

CREATE TABLE credit_document (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 sale_id uuid NOT NULL, event_key text NOT NULL, seller_id text NOT NULL,
 suborder_id uuid NOT NULL REFERENCES invoice_document, issued_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 item jsonb NOT NULL, total_paise bigint NOT NULL CHECK(total_paise>0),
 UNIQUE(sale_id,event_key), FOREIGN KEY(sale_id,event_key,seller_id) REFERENCES fixture_journal
);
CREATE TRIGGER credit_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON credit_document
 FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
CREATE VIEW settled_credit_source AS
 SELECT e.sale_id,e.event_key,e.seller_id,s.id suborder_id,
   item || jsonb_build_object('units',e.units) item,-j.cash total_paise
 FROM fixture_event e JOIN fixture_journal j USING(sale_id,event_key,seller_id)
 JOIN seller_order s ON s.purchase_id=e.sale_id AND s.seller_id=e.seller_id
 JOIN invoice_document d ON d.suborder_id=s.id
 CROSS JOIN LATERAL jsonb_array_elements(d.items) item
 WHERE e.kind='refund' AND item->>'id'=e.line_id::text AND j.cash<0;
CREATE FUNCTION issue_sample_credit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.cash<0 AND EXISTS(SELECT FROM fixture_event WHERE sale_id=NEW.sale_id AND event_key=NEW.event_key AND line_id IS NOT NULL AND kind='refund') THEN
 INSERT INTO credit_document(sale_id,event_key,seller_id,suborder_id,item,total_paise)
 SELECT * FROM settled_credit_source WHERE sale_id=NEW.sale_id AND event_key=NEW.event_key AND seller_id=NEW.seller_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Refund lacks issued invoice snapshot'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER settled_credit AFTER INSERT ON fixture_journal FOR EACH ROW EXECUTE FUNCTION issue_sample_credit();
INSERT INTO credit_document(sale_id,event_key,seller_id,suborder_id,item,total_paise) SELECT * FROM settled_credit_source;
ALTER TABLE sample_pdf DROP CONSTRAINT sample_pdf_kind_check, ADD CHECK(kind IN('quote','invoice','credit'));
INSERT INTO seller_artwork VALUES ('paper',decode('89504e470d0a1a0a0000000d4948445200000040000000400802000000250be689000000ef49444154789cedda310ac2501045d11f112d5c8c8bd2c61de80ab2049b6ccac558a4b31b064433c99fcf4de09dca22c8bb042c06bbc3fd52b66c470fa8a5009a02680aa02980a6009a02680aa0ad3de07d3bff7f601ff996b11f8e8f6bc69ea8c9dd2614504a19fbc13eb78b89ef36d1002f3d66c16eb324c0b398b92535a3bdda00137c2d59bb4d5a80f71d93bedbacfd67749202680aa02980a6009a02680aa02980a6009a02680aa06d3e207456f1771e7f3269e7f47c059f9c7d176a17131fed551db62ca6a664d96e9373999bfb5a2a477bf9a7c55f3189a3bd4effd8822980a6009a02680aa02980a600da07cd8f3571ae33ad460000000049454e44ae426082','hex'));
INSERT INTO seller_artwork VALUES ('folio',decode('89504e470d0a1a0a0000000d4948445200000040000000400802000000250be689000000f049444154789cedda310ac2501045d11f71135a58bb9194ba1297e34a52ea46ac2db20ebb61403493fcf9dc04dea92c82bc4bc062b03b5c1e65cb76f4805a0aa02980a6009a02680aa02980a600dada03def7d7ff07f6916f1987fe787d66ec899adc6d4201a59471e8ed73bb98f86e130df0d26316ec364b023c8b995b5233daab0d30c1d792b5dba40578df31e9bbcdda7f46272980a6009a02680aa02980a6009a02680aa02980a600dae6034267157fe7f12793764eb773f0c9d977a17631f1d15ed561cb626a4a96ed363997b9b9afa572b4977f5afc159338daebf48f2d9802680aa02980a6009a02680aa07d0031d53771e21b213c0000000049454e44ae426082','hex'));
