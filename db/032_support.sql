CREATE TABLE support_ticket(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),package_id uuid NOT NULL REFERENCES delivery_package,
 line_id uuid,ordinal int,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((line_id IS NULL)=(ordinal IS NULL)),
 FOREIGN KEY(package_id,line_id,ordinal) REFERENCES package_unit(package_id,line_id,ordinal),
 UNIQUE NULLS NOT DISTINCT(package_id,line_id,ordinal));
CREATE TABLE support_update(ticket uuid NOT NULL REFERENCES support_ticket,revision int NOT NULL CHECK(revision>0),
 action text NOT NULL,actor text NOT NULL,message text NOT NULL CHECK(length(trim(message)) BETWEEN 1 AND 320),
 queue text NOT NULL CHECK(queue IN('Seller','Platform')),assignee text REFERENCES staff_account,closed boolean NOT NULL DEFAULT false,
 at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(ticket,revision));
CREATE TRIGGER support_history_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON support_update FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
CREATE VIEW support_current AS SELECT t.*,e.revision,e.queue,e.assignee,e.closed FROM support_ticket t JOIN LATERAL
 (SELECT * FROM support_update WHERE ticket=t.id ORDER BY revision DESC LIMIT 1)e ON true;

-- Preserve original parcel timestamps and terminal states. New legacy actions feed the same conversation.
INSERT INTO support_ticket(package_id,created_at) SELECT c.suborder_id,min(h.recorded_at) FROM parcel_case c JOIN parcel_case_history h USING(suborder_id) GROUP BY c.suborder_id;
INSERT INTO support_update SELECT t.id,row_number() OVER(PARTITION BY t.id ORDER BY h.recorded_at,CASE h.status WHEN 'Open' THEN 1 WHEN 'Investigating' THEN 2 ELSE 3 END),h.status,
 CASE WHEN h.status='Open' THEN 'Buyer' ELSE coalesce(c.assigned_to,'Seller') END,'Delivery help · '||h.status,'Seller',
 CASE WHEN h.status<>'Open' THEN c.assigned_to END,h.status='Reviewed',h.recorded_at
 FROM parcel_case_history h JOIN parcel_case c USING(suborder_id) JOIN support_ticket t ON t.package_id=c.suborder_id AND t.line_id IS NULL;
CREATE FUNCTION mirror_parcel_history() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE tid uuid; last support_current%ROWTYPE; handler text;
BEGIN
 INSERT INTO support_ticket(package_id,created_at) VALUES(NEW.suborder_id,NEW.recorded_at) ON CONFLICT DO NOTHING;
 SELECT id INTO tid FROM support_ticket WHERE package_id=NEW.suborder_id AND line_id IS NULL FOR UPDATE;
 SELECT * INTO last FROM support_current WHERE id=tid;
 IF last.closed OR last.queue='Platform' THEN RAISE EXCEPTION 'Continue this case in order support'; END IF;
 SELECT assigned_to INTO handler FROM parcel_case WHERE suborder_id=NEW.suborder_id;
 INSERT INTO support_update VALUES(tid,coalesce(last.revision,0)+1,NEW.status,coalesce(handler,'Buyer'),'Delivery help · '||NEW.status,'Seller',handler,NEW.status='Reviewed',NEW.recorded_at);
 RETURN NEW;
END $$;
CREATE TRIGGER mirror_parcel AFTER INSERT ON parcel_case_history FOR EACH ROW EXECUTE FUNCTION mirror_parcel_history();
