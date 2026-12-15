ALTER TABLE staff_account DROP CONSTRAINT staff_account_check,DROP CONSTRAINT staff_account_role_check,
 ADD CHECK(role IN ('operator','seller','admin','employee','moderator','finance_operator','finance_approver')),
 ADD CHECK((role IN ('admin','moderator','finance_operator','finance_approver'))=(seller_id IS NULL));
INSERT INTO staff_account(id,role) VALUES('settlement-desk','finance_operator'),('settlement-review','finance_approver');
CREATE TABLE commission_policy(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,effective_at timestamptz NOT NULL UNIQUE,
 rate_bp int NOT NULL CHECK(rate_bp=500),actor text NOT NULL REFERENCES staff_account,reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 160),
 recorded_at timestamptz NOT NULL DEFAULT statement_timestamp());
INSERT INTO commission_policy(effective_at,rate_bp,actor,reason) VALUES('-infinity',500,'settlement-review','Initial synthetic marketplace schedule');
CREATE TRIGGER policy_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON commission_policy FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
ALTER TABLE fixture_item ADD COLUMN policy_id bigint REFERENCES commission_policy;
CREATE FUNCTION snapshot_commission() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE placed timestamptz;
BEGIN
 SELECT placed_at INTO placed FROM purchase WHERE id=NEW.sale_id;
 IF placed IS NOT NULL THEN
 IF (SELECT kind FROM seller WHERE id=NEW.seller_id)='first_party' THEN NEW.rate_bp:=0;
 ELSE SELECT id,rate_bp INTO STRICT NEW.policy_id,NEW.rate_bp FROM commission_policy WHERE effective_at<=placed ORDER BY effective_at DESC LIMIT 1;
 END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER purchase_policy BEFORE INSERT ON fixture_item FOR EACH ROW EXECUTE FUNCTION snapshot_commission();
CREATE TABLE settlement_batch(sale_id uuid PRIMARY KEY REFERENCES purchase,state text NOT NULL CHECK(state IN('Held','Approved','Failed','Settled')),
 version integer NOT NULL, approved_amounts jsonb NOT NULL DEFAULT '{}',prepared_by text NOT NULL REFERENCES staff_account);
CREATE TABLE settlement_audit(sale_id uuid REFERENCES settlement_batch,version integer,actor text NOT NULL REFERENCES staff_account,
 state text NOT NULL,reason text NOT NULL,at timestamptz NOT NULL DEFAULT statement_timestamp(),PRIMARY KEY(sale_id,version));
CREATE TRIGGER batch_audit_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON settlement_audit FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
-- Preserve the exact amounts behind each approval, including superseded approvals.
ALTER TABLE settlement_audit ADD COLUMN approved_amounts jsonb NOT NULL DEFAULT '{}';
CREATE FUNCTION retain_batch_amounts() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 SELECT approved_amounts INTO STRICT NEW.approved_amounts FROM settlement_batch WHERE sale_id=NEW.sale_id AND version=NEW.version;
 RETURN NEW;
END $$;
CREATE TRIGGER retain_batch_approval BEFORE INSERT ON settlement_audit FOR EACH ROW EXECUTE FUNCTION retain_batch_amounts();
