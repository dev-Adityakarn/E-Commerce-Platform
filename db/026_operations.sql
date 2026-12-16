ALTER TABLE seller ADD COLUMN trading_paused boolean NOT NULL DEFAULT false;
CREATE VIEW purchasable_offer AS SELECT o.* FROM offer o JOIN seller s ON s.id=o.seller_id WHERE NOT s.trading_paused;
CREATE TABLE trading_decision(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,seller_id text NOT NULL REFERENCES seller,
 paused boolean NOT NULL,actor text NOT NULL REFERENCES staff_account,reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 240),
 decided_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TRIGGER trading_history_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON trading_decision FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();

CREATE VIEW reconciliation_signal AS
 SELECT md5(jsonb_build_array(t.batch,t.reference,t.result,ARRAY(SELECT r.event_id FROM provider_report r WHERE r.batch=t.batch AND r.reference=t.reference ORDER BY r.event_id))::text) id,
 t.seller_id,t.batch,t.reference,t.result FROM transfer_reconciliation t WHERE t.result IN ('Missing report','Mismatch','Duplicate confirmation')
 UNION ALL SELECT r.event_id::text,r.seller_id,r.batch,r.reference,'Unmatched report' FROM provider_report r WHERE NOT EXISTS(SELECT FROM projected_transfer t WHERE t.batch=r.batch AND t.reference=r.reference);
CREATE TABLE reconciliation_action(
 signal text NOT NULL,step int NOT NULL CHECK(step BETWEEN 1 AND 3),actor text NOT NULL REFERENCES staff_account,
 reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 240),seller_id text NOT NULL,batch text NOT NULL,reference text NOT NULL,result text NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(signal,step));
CREATE TRIGGER reconciliation_history_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON reconciliation_action FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
