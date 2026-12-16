CREATE TABLE delivery_package(id uuid PRIMARY KEY,group_id uuid NOT NULL REFERENCES seller_order,
 sequence int NOT NULL CHECK(sequence>0),UNIQUE(group_id,sequence),UNIQUE(group_id,id));
INSERT INTO delivery_package SELECT id,id,1 FROM seller_order;
CREATE FUNCTION open_delivery_package() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN INSERT INTO delivery_package VALUES(NEW.id,NEW.id,1);RETURN NEW;END $$;
CREATE TRIGGER default_package AFTER INSERT ON seller_order FOR EACH ROW EXECUTE FUNCTION open_delivery_package();
ALTER TABLE purchase_line ADD UNIQUE(suborder_id,id);
CREATE TABLE package_unit(group_id uuid NOT NULL,package_id uuid NOT NULL,line_id uuid NOT NULL,ordinal int NOT NULL,
 PRIMARY KEY(line_id,ordinal),FOREIGN KEY(line_id,ordinal) REFERENCES unit_allocation,
 FOREIGN KEY(group_id,line_id) REFERENCES purchase_line(suborder_id,id),
 FOREIGN KEY(group_id,package_id) REFERENCES delivery_package(group_id,id));
INSERT INTO package_unit SELECT l.suborder_id,l.suborder_id,a.line_id,a.ordinal FROM unit_allocation a JOIN purchase_line l ON l.id=a.line_id;
CREATE FUNCTION pack_new_unit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN INSERT INTO package_unit SELECT suborder_id,suborder_id,NEW.line_id,NEW.ordinal FROM purchase_line WHERE id=NEW.line_id;RETURN NEW;END $$;
CREATE TRIGGER default_unit_package AFTER INSERT ON unit_allocation FOR EACH ROW EXECUTE FUNCTION pack_new_unit();
-- Historical scan/case keys become package keys. The original package keeps its delivery group UUID.
ALTER TABLE parcel_event DROP CONSTRAINT parcel_event_suborder_id_fkey,ADD FOREIGN KEY(suborder_id) REFERENCES delivery_package(id);
ALTER TABLE parcel_case DROP CONSTRAINT parcel_case_suborder_id_fkey,ADD FOREIGN KEY(suborder_id) REFERENCES delivery_package(id);
DROP TRIGGER track_stage ON seller_order;
CREATE TRIGGER track_stage AFTER UPDATE OF stage ON seller_order FOR EACH ROW
WHEN(OLD.stage IS DISTINCT FROM NEW.stage) EXECUTE FUNCTION track_workflow_stage();
CREATE OR REPLACE FUNCTION track_workflow_stage() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE label text;
BEGIN
 IF EXISTS(SELECT FROM delivery_package WHERE group_id=NEW.id AND sequence>1) THEN RETURN NEW; END IF;
 label:=CASE NEW.stage WHEN 'Packed' THEN 'Label created' WHEN 'Dispatched' THEN 'Picked up' WHEN 'Delivered' THEN 'Delivered' END;
 IF OLD.stage IS DISTINCT FROM NEW.stage AND label IS NOT NULL AND NOT EXISTS(SELECT FROM parcel_event WHERE suborder_id=NEW.id AND kind=label) THEN
 INSERT INTO parcel_event(suborder_id,kind,occurred_at) VALUES(NEW.id,label,statement_timestamp());
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE VIEW package_tracking AS
 SELECT pkg.id,s.purchase_id,s.seller_id,s.seller_name,s.invoice_no,
 CASE WHEN pkg.sequence=1 AND group_count.n=1 AND s.stage='Delivered' THEN 'Delivered' ELSE coalesce(physical.kind,
 CASE WHEN group_count.n>1 THEN 'Preparing' ELSE CASE s.stage WHEN 'Dispatched' THEN 'Picked up' WHEN 'Packed' THEN 'Label created' ELSE 'Preparing' END END) END status,
 physical.occurred_at last_event,coalesce(feed.kind='Feed unavailable',false) unavailable,
 coalesce(physical.occurred_at < now()-interval '48 hours',false) stale,
 coalesce((SELECT jsonb_agg(to_jsonb(e)-'suborder_id' ORDER BY occurred_at DESC,received_at DESC,event_id) FROM parcel_event e WHERE e.suborder_id=pkg.id),'[]') events,
 c.status case_status,c.assigned_to,coalesce((SELECT jsonb_agg(jsonb_build_object('status',h.status,'at',h.recorded_at) ORDER BY recorded_at) FROM parcel_case_history h WHERE h.suborder_id=pkg.id),'[]') case_history,
 (SELECT jsonb_agg(jsonb_build_object('title',g.title,'units',g.units,'colour',g.colour,'line',g.id) ORDER BY g.id) FROM
 (SELECT l.id,l.title,l.colour,count(*)::int units FROM package_unit u JOIN purchase_line l ON l.id=u.line_id WHERE u.package_id=pkg.id GROUP BY l.id) g) items,
 pkg.sequence,pkg.group_id,group_count.n package_count
 FROM delivery_package pkg JOIN seller_order s ON s.id=pkg.group_id CROSS JOIN LATERAL (SELECT count(*)::int n FROM delivery_package other WHERE other.group_id=s.id) group_count LEFT JOIN parcel_case c ON c.suborder_id=pkg.id
 LEFT JOIN LATERAL(SELECT e.* FROM parcel_event e WHERE e.suborder_id=pkg.id AND kind NOT LIKE 'Feed %' ORDER BY
 (kind='Delivered') DESC,(kind<>'Label created') DESC,occurred_at DESC,received_at DESC,event_id LIMIT 1) physical ON true
 LEFT JOIN LATERAL(SELECT kind FROM parcel_event e WHERE e.suborder_id=pkg.id AND kind LIKE 'Feed %' ORDER BY occurred_at DESC,received_at DESC,event_id LIMIT 1) feed ON true;
-- Local review target. A caller can supply a fixed observation time for boundary tests.
CREATE FUNCTION case_review_due(state text,opened timestamptz,observed timestamptz)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
 SELECT coalesce(state IN ('Open','Investigating') AND observed>=opened+interval '24 hours',false)
$$;
