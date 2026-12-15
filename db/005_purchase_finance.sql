ALTER TABLE fixture_sale ADD COLUMN purchase_id uuid UNIQUE REFERENCES purchase;
ALTER TABLE fixture_item ALTER COLUMN price_paise TYPE bigint;
ALTER TABLE fixture_event DROP CONSTRAINT fixture_event_check, DROP CONSTRAINT fixture_event_kind_check,
 ADD COLUMN line_id uuid REFERENCES purchase_line,
 ADD CHECK ((kind='payment' AND seller_id IS NULL AND units IS NULL) OR
 (kind='refund' AND seller_id IS NOT NULL AND units IS NOT NULL AND units>0) OR
 (kind='payout' AND seller_id IS NOT NULL AND units IS NULL));
CREATE UNIQUE INDEX one_settlement_per_seller ON fixture_event(sale_id,seller_id) WHERE kind='payout';
ALTER TABLE fixture_journal DROP CONSTRAINT fixture_journal_check,
 ALTER COLUMN cash TYPE bigint,ALTER COLUMN own_revenue TYPE bigint,ALTER COLUMN commission TYPE bigint,ALTER COLUMN payable TYPE bigint,
 ADD COLUMN disbursed bigint NOT NULL DEFAULT 0,ADD COLUMN recovery bigint NOT NULL DEFAULT 0,
 ADD CHECK(cash+own_revenue+commission+payable+disbursed+recovery=0);

-- Gross delivered price includes shipping. Commission is rounded down per item unit and excludes shipping.
CREATE FUNCTION post_order_payment(order_id uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO fixture_sale(id,purchase_id) VALUES(order_id,order_id);
 INSERT INTO fixture_item(sale_id,seller_id,units,price_paise,rate_bp)
 SELECT order_id,s.seller_id,1,sum((l.price_paise::bigint+l.shipping_paise)*l.units),
 CASE WHEN m.kind='first_party' THEN 0 ELSE 500 END
 FROM seller_order s JOIN purchase_line l ON l.suborder_id=s.id JOIN seller m ON m.id=s.seller_id
 WHERE s.purchase_id=order_id GROUP BY s.seller_id,m.kind;
 INSERT INTO fixture_event(sale_id,event_key,version,kind) VALUES(order_id,'paid',1,'payment');
 INSERT INTO fixture_journal(sale_id,event_key,seller_id,cash,own_revenue,commission,payable)
 SELECT order_id,'paid',i.seller_id,i.price_paise,
 CASE WHEN i.rate_bp=0 THEN -i.price_paise ELSE 0 END,-f.fee,
 CASE WHEN i.rate_bp=0 THEN 0 ELSE f.fee-i.price_paise END
 FROM fixture_item i CROSS JOIN LATERAL (
 SELECT sum((l.price_paise::bigint*i.rate_bp/10000)*l.units)::bigint AS fee FROM purchase_line l
 JOIN seller_order s ON s.id=l.suborder_id WHERE s.purchase_id=order_id AND s.seller_id=i.seller_id
 ) f WHERE i.sale_id=order_id;
END $$;
SELECT post_order_payment(id) FROM purchase;
