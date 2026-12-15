ALTER TABLE seller_order ADD COLUMN delivered_at timestamptz;
-- Legacy delivery timestamps are unknown. Start eligibility at migration time.
UPDATE seller_order SET delivered_at=statement_timestamp() WHERE stage='Delivered';
CREATE FUNCTION stamp_delivery() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.stage='Delivered' AND OLD.stage<>'Delivered' THEN NEW.delivered_at:=clock_timestamp(); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER delivery_stamp BEFORE UPDATE OF stage ON seller_order FOR EACH ROW EXECUTE FUNCTION stamp_delivery();
CREATE TABLE seller_period(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,seller_id text NOT NULL REFERENCES seller,
 cutoff timestamptz NOT NULL,state text NOT NULL CHECK(state IN('Held','Approved','Closed')),
 revision integer NOT NULL DEFAULT 1, maker text NOT NULL REFERENCES staff_account,
 snapshot jsonb NOT NULL, reference uuid UNIQUE, UNIQUE(seller_id,cutoff));
CREATE UNIQUE INDEX one_open_period ON seller_period(seller_id) WHERE state<>'Closed';
CREATE TABLE period_history(period_id bigint REFERENCES seller_period,revision integer,actor text NOT NULL REFERENCES staff_account,
 reason text NOT NULL,snapshot jsonb NOT NULL,at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(period_id,revision));
CREATE TRIGGER period_history_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON period_history FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
ALTER TABLE fixture_event DROP CONSTRAINT fixture_event_check, ADD CHECK(
 (kind='payment' AND seller_id IS NULL AND units IS NULL) OR
 (kind='refund' AND seller_id IS NOT NULL AND units>0 AND units IS NOT NULL) OR
 (kind IN('payout','period_close','recovery_offset') AND seller_id IS NOT NULL AND units IS NULL));
ALTER TABLE fixture_journal ADD COLUMN clearing bigint NOT NULL DEFAULT 0,
 DROP CONSTRAINT fixture_journal_check, ADD CHECK(cash+own_revenue+commission+payable+disbursed+recovery+clearing=0);
-- Existing journal rows receive the migration timestamp as a conservative lower
-- bound for using future receipts. New refunds record their actual posting time.
ALTER TABLE fixture_journal ADD COLUMN recorded_at timestamptz NOT NULL DEFAULT clock_timestamp();
CREATE TABLE period_callback(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,period_id bigint REFERENCES seller_period,
 revision integer NOT NULL,actor text NOT NULL REFERENCES staff_account, result text NOT NULL,
 reference_digest text,at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TRIGGER callback_history_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON period_callback FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
CREATE TABLE receipt_hold_event(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 suborder_id uuid NOT NULL REFERENCES seller_order,held boolean NOT NULL, reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 160),
 actor text NOT NULL REFERENCES staff_account, at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE INDEX receipt_hold_latest ON receipt_hold_event(suborder_id,id DESC);
CREATE TRIGGER receipt_hold_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON receipt_hold_event FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
CREATE VIEW current_receipt_hold AS SELECT DISTINCT ON(suborder_id) suborder_id,held,reason FROM receipt_hold_event ORDER BY suborder_id,id DESC;
