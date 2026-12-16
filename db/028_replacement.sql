ALTER TABLE package_unit ADD UNIQUE(package_id,line_id,ordinal);
CREATE TABLE replacement_event(
 original_package uuid NOT NULL,line_id uuid NOT NULL,ordinal int NOT NULL,
 step int NOT NULL CHECK(step BETWEEN 1 AND 6),actor text REFERENCES staff_account,
 warehouse_id text REFERENCES warehouse,shipment uuid UNIQUE,at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(line_id,ordinal,step),FOREIGN KEY(original_package,line_id,ordinal) REFERENCES package_unit(package_id,line_id,ordinal),
 CHECK((step IN (1,6))=(actor IS NULL)),CHECK((step IN (3,4))=(warehouse_id IS NOT NULL)),CHECK((step=4)=(shipment IS NOT NULL)));
CREATE TRIGGER replacement_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON replacement_event FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
