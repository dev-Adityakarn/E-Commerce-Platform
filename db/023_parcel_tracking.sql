-- One package per seller delivery group in this slice.
CREATE TABLE parcel_event(
 event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),suborder_id uuid NOT NULL REFERENCES seller_order,
 kind text NOT NULL CHECK(kind IN('Label created','Picked up','Delayed','Delivered','Feed unavailable','Feed restored')),
 occurred_at timestamptz NOT NULL,received_at timestamptz NOT NULL DEFAULT clock_timestamp(),CHECK(occurred_at<=received_at));
CREATE INDEX parcel_timeline ON parcel_event(suborder_id,occurred_at DESC,received_at DESC);
CREATE TRIGGER parcel_event_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON parcel_event FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
CREATE FUNCTION track_workflow_stage() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE label text;
BEGIN
 label:=CASE NEW.stage WHEN 'Packed' THEN 'Label created' WHEN 'Dispatched' THEN 'Picked up' WHEN 'Delivered' THEN 'Delivered' END;
 IF OLD.stage IS DISTINCT FROM NEW.stage AND label IS NOT NULL AND NOT EXISTS(SELECT FROM parcel_event WHERE suborder_id=NEW.id AND kind=label) THEN
 INSERT INTO parcel_event(suborder_id,kind,occurred_at) VALUES(NEW.id,label,statement_timestamp());
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER track_stage AFTER UPDATE OF stage ON seller_order FOR EACH ROW EXECUTE FUNCTION track_workflow_stage();
CREATE TABLE parcel_case(suborder_id uuid PRIMARY KEY REFERENCES seller_order,assigned_to text REFERENCES staff_account,
 status text NOT NULL CHECK(status IN('Open','Investigating','Reviewed')));
CREATE TABLE parcel_case_history(suborder_id uuid REFERENCES parcel_case, status text NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(suborder_id,status));
CREATE TRIGGER parcel_history_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON parcel_case_history FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
CREATE VIEW package_tracking AS
 SELECT s.id,s.purchase_id,s.seller_id,s.seller_name,s.invoice_no,
 CASE WHEN s.stage='Delivered' THEN 'Delivered' ELSE coalesce(physical.kind,
 CASE s.stage WHEN 'Dispatched' THEN 'Picked up' WHEN 'Packed' THEN 'Label created' ELSE 'Preparing' END) END status,
 physical.occurred_at last_event,coalesce(feed.kind='Feed unavailable',false) unavailable,
 coalesce(physical.occurred_at < now()-interval '48 hours',false) stale,
 coalesce((SELECT jsonb_agg(to_jsonb(e)-'suborder_id' ORDER BY occurred_at DESC,received_at DESC,event_id) FROM parcel_event e WHERE e.suborder_id=s.id),'[]') events,
 c.status case_status,c.assigned_to,coalesce((SELECT jsonb_agg(jsonb_build_object('status',h.status,'at',h.recorded_at) ORDER BY recorded_at) FROM parcel_case_history h WHERE h.suborder_id=s.id),'[]') case_history,
 (SELECT jsonb_agg(jsonb_build_object('title',l.title,'units',l.units,'colour',l.colour) ORDER BY l.id) FROM purchase_line l WHERE l.suborder_id=s.id) items
 FROM seller_order s LEFT JOIN parcel_case c ON c.suborder_id=s.id
 LEFT JOIN LATERAL(SELECT e.* FROM parcel_event e WHERE e.suborder_id=s.id AND kind NOT LIKE 'Feed %' ORDER BY
 (kind='Delivered') DESC,(kind<>'Label created') DESC,occurred_at DESC,received_at DESC,event_id LIMIT 1) physical ON true
 LEFT JOIN LATERAL(SELECT kind FROM parcel_event e WHERE e.suborder_id=s.id AND kind LIKE 'Feed %' ORDER BY occurred_at DESC,received_at DESC,event_id LIMIT 1) feed ON true;
