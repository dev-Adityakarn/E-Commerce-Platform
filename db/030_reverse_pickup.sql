CREATE TABLE pickup_event(package_id uuid NOT NULL,line_id uuid NOT NULL,ordinal int NOT NULL,
 revision int NOT NULL CHECK(revision>0),state text NOT NULL CHECK(state IN('Booked','Missed','Collected')),
 window_start timestamptz NOT NULL,window_end timestamptz NOT NULL CHECK(window_end>window_start),
 simulated_at timestamptz NOT NULL,actor text REFERENCES staff_account,PRIMARY KEY(line_id,ordinal,revision),
 FOREIGN KEY(package_id,line_id,ordinal) REFERENCES package_unit(package_id,line_id,ordinal),
 CHECK((state='Booked')=(actor IS NULL)));
CREATE TRIGGER pickup_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON pickup_event FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
CREATE TABLE pickup_evidence(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),line_id uuid NOT NULL,ordinal int NOT NULL,
 revision int NOT NULL,mime text NOT NULL CHECK(mime='text/plain'),bytes bytea NOT NULL CHECK(octet_length(bytes) BETWEEN 1 AND 256),
 UNIQUE(line_id,ordinal,revision),FOREIGN KEY(line_id,ordinal,revision) REFERENCES pickup_event);
CREATE TRIGGER evidence_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON pickup_evidence FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
