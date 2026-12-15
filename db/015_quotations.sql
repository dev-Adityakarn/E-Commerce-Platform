CREATE TABLE quotation (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 basket_id uuid NOT NULL REFERENCES basket,
 revision integer NOT NULL CHECK (revision>0),
 currency text NOT NULL DEFAULT 'INR' CHECK(currency='INR'),
 issued_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 expires_at timestamptz NOT NULL DEFAULT statement_timestamp()+interval '15 minutes',
 lines jsonb NOT NULL CHECK(jsonb_typeof(lines)='array' AND jsonb_array_length(lines)>0),
 UNIQUE(basket_id,revision), CHECK(expires_at>issued_at)
);
CREATE TRIGGER quotation_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON quotation
 FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
CREATE TABLE quotation_conversion (
 quotation_id uuid PRIMARY KEY REFERENCES quotation,
 purchase_id uuid NOT NULL UNIQUE REFERENCES purchase,
 accepted_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
