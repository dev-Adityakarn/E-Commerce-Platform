-- Checkout reserves warehouses in warehouse_id order; ordinals use that same order.
CREATE VIEW reserved_unit_source AS
 SELECT line_id,warehouse_id,generate_series((ending-units+1)::int,ending::int) ordinal FROM
 (SELECT r.*,sum(units) OVER(PARTITION BY line_id ORDER BY warehouse_id) ending FROM reservation r) ranges;
CREATE TABLE unit_cancellation(
 package_id uuid NOT NULL,line_id uuid NOT NULL,ordinal int NOT NULL,warehouse_id text NOT NULL,previous int NOT NULL CHECK(previous>=0),
 at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(line_id,ordinal),UNIQUE(line_id,previous),
 FOREIGN KEY(package_id,line_id,ordinal) REFERENCES package_unit(package_id,line_id,ordinal),
 FOREIGN KEY(line_id,warehouse_id) REFERENCES reservation(line_id,warehouse_id));
CREATE TRIGGER cancellation_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON unit_cancellation FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
CREATE VIEW shipping_unit AS SELECT u.* FROM package_unit u WHERE NOT EXISTS(SELECT FROM unit_cancellation k WHERE (k.line_id,k.ordinal)=(u.line_id,u.ordinal));
CREATE OR REPLACE FUNCTION bind_unit_credit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE line uuid:=(NEW.item->>'id')::uuid; unit_number int;
BEGIN
 SELECT ordinal INTO unit_number FROM (SELECT line_id,ordinal,previous FROM return_refund UNION ALL SELECT line_id,ordinal,previous FROM unit_cancellation) assignments WHERE line_id=line AND previous=split_part(NEW.event_key,':',3)::int;
 IF unit_number IS NULL THEN
 SELECT a.ordinal INTO STRICT unit_number FROM unit_allocation a
 WHERE a.line_id=line AND NOT EXISTS(SELECT FROM unit_redemption r WHERE (r.line_id,r.ordinal)=(a.line_id,a.ordinal))
 AND NOT EXISTS(SELECT FROM return_refund f WHERE (f.line_id,f.ordinal)=(a.line_id,a.ordinal))
 ORDER BY a.ordinal LIMIT 1;
 END IF;
 INSERT INTO unit_redemption VALUES(line,unit_number,NEW.total_paise,NEW.id);
 RETURN NEW;
END $$;
CREATE OR REPLACE VIEW package_tracking AS
 SELECT pkg.id,s.purchase_id,s.seller_id,s.seller_name,s.invoice_no,
 CASE WHEN EXISTS(SELECT FROM unit_cancellation WHERE package_id=pkg.id) AND NOT EXISTS(SELECT FROM shipping_unit WHERE package_id=pkg.id) THEN 'Cancelled' WHEN pkg.sequence=1 AND group_count.n=1 AND s.stage='Delivered' THEN 'Delivered' ELSE coalesce(physical.kind,
 CASE WHEN group_count.n>1 THEN 'Preparing' ELSE CASE s.stage WHEN 'Dispatched' THEN 'Picked up' WHEN 'Packed' THEN 'Label created' ELSE 'Preparing' END END) END status,
 physical.occurred_at last_event,coalesce(feed.kind='Feed unavailable',false) unavailable,
 coalesce(physical.occurred_at < now()-interval '48 hours',false) stale,
 coalesce((SELECT jsonb_agg(to_jsonb(e)-'suborder_id' ORDER BY occurred_at DESC,received_at DESC,event_id) FROM parcel_event e WHERE e.suborder_id=pkg.id),'[]') events,
 c.status case_status,c.assigned_to,coalesce((SELECT jsonb_agg(jsonb_build_object('status',h.status,'at',h.recorded_at) ORDER BY recorded_at) FROM parcel_case_history h WHERE h.suborder_id=pkg.id),'[]') case_history,
 coalesce((SELECT jsonb_agg(jsonb_build_object('title',g.title,'units',g.units,'colour',g.colour,'line',g.id) ORDER BY g.id) FROM
 (SELECT l.id,l.title,l.colour,count(*)::int units FROM shipping_unit u JOIN purchase_line l ON l.id=u.line_id WHERE u.package_id=pkg.id GROUP BY l.id) g),'[]'::jsonb) items,
 pkg.sequence,pkg.group_id,group_count.n package_count
 FROM delivery_package pkg JOIN seller_order s ON s.id=pkg.group_id CROSS JOIN LATERAL (SELECT count(*)::int n FROM delivery_package other WHERE other.group_id=s.id) group_count LEFT JOIN parcel_case c ON c.suborder_id=pkg.id
 LEFT JOIN LATERAL(SELECT e.* FROM parcel_event e WHERE e.suborder_id=pkg.id AND kind NOT LIKE 'Feed %' ORDER BY
 (kind='Delivered') DESC,(kind<>'Label created') DESC,occurred_at DESC,received_at DESC,event_id LIMIT 1) physical ON true
 LEFT JOIN LATERAL(SELECT kind FROM parcel_event e WHERE e.suborder_id=pkg.id AND kind LIKE 'Feed %' ORDER BY occurred_at DESC,received_at DESC,event_id LIMIT 1) feed ON true;
CREATE VIEW cancellation_eligibility AS
 SELECT u.*,w.warehouse_id,CASE
 WHEN k.line_id IS NOT NULL THEN 'Cancelled'
 WHEN EXISTS(SELECT FROM replacement_event e WHERE (e.line_id,e.ordinal)=(u.line_id,u.ordinal)) THEN 'Replacement already requested'
 WHEN EXISTS(SELECT FROM returned_unit r WHERE (r.line_id,r.ordinal)=(u.line_id,u.ordinal)) THEN 'Return already received'
 WHEN EXISTS(SELECT FROM unit_redemption r WHERE (r.line_id,r.ordinal)=(u.line_id,u.ordinal)) THEN 'Already refunded'
 WHEN t.status='Delivered' THEN 'Package delivered'
 WHEN t.status='Delayed' THEN 'Dispatch status needs review'
 WHEN t.status NOT IN ('Preparing','Label created') OR EXISTS(SELECT FROM parcel_event e WHERE e.suborder_id=u.package_id AND e.kind IN ('Picked up','Delivered','Delayed')) THEN 'Dispatch already started'
 WHEN t.unavailable THEN 'Tracking unavailable'
 WHEN w.warehouse_id IS NULL THEN 'Original reservation unavailable'
 END reason
 FROM package_unit u JOIN package_tracking t ON t.id=u.package_id LEFT JOIN reserved_unit_source w USING(line_id,ordinal)
 LEFT JOIN unit_cancellation k ON (k.line_id,k.ordinal)=(u.line_id,u.ordinal);
