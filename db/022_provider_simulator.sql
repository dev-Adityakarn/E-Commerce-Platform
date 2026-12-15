CREATE TABLE provider_enrollment(
 seller_id text PRIMARY KEY REFERENCES seller,status text NOT NULL CHECK(status IN('Pending','Eligible','Suspended','Returned')),
 revision int NOT NULL CHECK(revision>0), applicant text NOT NULL REFERENCES staff_account);
CREATE TABLE enrollment_history(
 seller_id text REFERENCES seller,revision int,status text NOT NULL,actor text NOT NULL REFERENCES staff_account,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(seller_id,revision));
CREATE TRIGGER enrollment_history_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON enrollment_history FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
CREATE FUNCTION gate_simulated_disbursement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM seller_id FROM provider_enrollment WHERE seller_id=NEW.seller_id AND status='Eligible' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Seller needs simulated payout approval'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER payout_eligibility BEFORE INSERT ON fixture_journal FOR EACH ROW WHEN(NEW.disbursed<0) EXECUTE FUNCTION gate_simulated_disbursement();

CREATE TABLE provider_report(event_id uuid PRIMARY KEY, seller_id text NOT NULL, batch text NOT NULL, reference text NOT NULL,
 amount bigint NOT NULL CHECK(amount>0),currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 stage text NOT NULL CHECK(stage IN ('Submitted','Confirmed')),received_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE INDEX provider_report_batch ON provider_report(batch,reference);
CREATE TRIGGER report_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON provider_report FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
CREATE VIEW projected_transfer AS
 SELECT 'period-'||p.id batch,p.reference::text reference,p.seller_id,-sum(j.disbursed)::bigint amount,'INR' currency
 FROM seller_period p JOIN fixture_journal j ON j.seller_id=p.seller_id AND j.event_key='period:'||p.id||':period_close'
 WHERE p.state='Closed' AND p.reference IS NOT NULL GROUP BY p.id HAVING sum(j.disbursed)<0
 UNION ALL
 SELECT 'order-'||j.sale_id,j.event_key||':'||j.sale_id,j.seller_id,-j.disbursed,'INR'
 FROM fixture_journal j JOIN purchase p ON p.id=j.sale_id WHERE j.event_key='payout:'||j.seller_id AND j.disbursed<0;
CREATE VIEW transfer_reconciliation AS
 SELECT p.*,CASE WHEN count(r.event_id)=0 THEN 'Missing report'
 WHEN bool_or(r.seller_id<>p.seller_id OR r.amount<>p.amount OR r.currency<>p.currency) THEN 'Mismatch'
 WHEN count(*) FILTER(WHERE r.stage='Confirmed')>1 THEN 'Duplicate confirmation'
 WHEN count(*) FILTER(WHERE r.stage='Confirmed')=1 THEN 'Confirmed' ELSE 'Awaiting confirmation' END result
 FROM projected_transfer p LEFT JOIN provider_report r ON r.batch=p.batch AND r.reference=p.reference
 GROUP BY p.batch,p.reference,p.seller_id,p.amount,p.currency;
