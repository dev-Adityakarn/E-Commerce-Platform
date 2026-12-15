CREATE TABLE invoice_document(
 suborder_id uuid PRIMARY KEY REFERENCES seller_order,
 number bigint NOT NULL UNIQUE, issued_at timestamptz NOT NULL,
 issuer text NOT NULL, currency text NOT NULL CHECK(currency='INR'),
 items jsonb NOT NULL, total_paise bigint NOT NULL CHECK(total_paise>0)
);
CREATE TRIGGER invoice_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON invoice_document
 FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
CREATE FUNCTION issue_demo_invoices(target uuid) RETURNS void LANGUAGE sql AS $$
 INSERT INTO invoice_document
 SELECT s.id,s.invoice_no,p.placed_at,s.seller_name,'INR',
 jsonb_agg(to_jsonb(l) ORDER BY l.offer_id,l.id),
 sum(l.units*(l.price_paise::bigint+l.shipping_paise))
 FROM seller_order s JOIN purchase p ON p.id=s.purchase_id JOIN purchase_line l ON l.suborder_id=s.id
 WHERE s.purchase_id=target GROUP BY s.id,p.id ON CONFLICT(suborder_id) DO NOTHING
$$;
SELECT issue_demo_invoices(id) FROM purchase;
