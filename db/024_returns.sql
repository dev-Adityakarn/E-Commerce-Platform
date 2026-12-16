ALTER TABLE staff_account DROP CONSTRAINT staff_account_check,DROP CONSTRAINT staff_account_role_check,
 ADD CHECK(role IN ('operator','seller','admin','employee','moderator','finance_operator','finance_approver','return_support')),
 ADD CHECK((role IN ('admin','moderator','finance_operator','finance_approver','return_support'))=(seller_id IS NULL));
INSERT INTO staff_account(id,role) VALUES('returns-support','return_support');
CREATE TABLE returned_unit(line_id uuid REFERENCES purchase_line,ordinal integer CHECK(ordinal>0),
 warehouse_id text NOT NULL,seller_id text NOT NULL,disposition text NOT NULL CHECK(disposition IN('Awaiting inspection','Restocked','Quarantined')),
 PRIMARY KEY(line_id,ordinal),FOREIGN KEY(warehouse_id,seller_id) REFERENCES warehouse(id,seller_id));
CREATE TABLE return_refund(line_id uuid PRIMARY KEY REFERENCES purchase_line,previous integer NOT NULL CHECK(previous>=0),
 assignee text NOT NULL REFERENCES staff_account,state text NOT NULL CHECK(state IN('Pending','Refunded')));
CREATE TABLE return_trace(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,line_id uuid NOT NULL REFERENCES purchase_line,ordinal integer,
 action text NOT NULL,actor text NOT NULL REFERENCES staff_account,at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TRIGGER return_trace_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON return_trace FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
