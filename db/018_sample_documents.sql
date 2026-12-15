-- Preserve platform identity with each issued revision. Seller invoices already
-- persist the issuer; the printable wordmark is that exact snapshot.
ALTER TABLE quotation ADD COLUMN issuer text NOT NULL DEFAULT 'Folio Supply';
CREATE TABLE sample_pdf (
 kind text NOT NULL CHECK(kind IN ('quote','invoice')),
 document_id uuid NOT NULL,
 content bytea NOT NULL,
 PRIMARY KEY(kind, document_id)
);
CREATE TRIGGER sample_pdf_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON sample_pdf
 FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
