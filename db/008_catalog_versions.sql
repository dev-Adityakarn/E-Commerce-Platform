CREATE TABLE category_revision(category_id uuid NOT NULL REFERENCES market_category,version integer NOT NULL CHECK(version>0),schema jsonb NOT NULL CHECK(jsonb_typeof(schema)='object'),PRIMARY KEY(category_id,version));
CREATE FUNCTION text_schema(keys text[]) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
 SELECT coalesce(jsonb_object_agg(k,'{"type":"text"}'::jsonb),'{}'::jsonb) FROM unnest(keys) k
$$;
WITH RECURSIVE inherited AS (
 SELECT id,text_schema(required_keys) schema FROM market_category WHERE parent IS NULL
 UNION ALL SELECT c.id,p.schema||text_schema(c.required_keys) FROM market_category c JOIN inherited p ON p.id=c.parent)
INSERT INTO category_revision SELECT id,1,schema FROM inherited;
CREATE FUNCTION start_category_revision() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_schema jsonb;
BEGIN
 SELECT schema INTO parent_schema FROM category_revision WHERE category_id=NEW.parent ORDER BY version DESC LIMIT 1;
 INSERT INTO category_revision VALUES(NEW.id,1,text_schema(NEW.required_keys)||coalesce(parent_schema,'{}'::jsonb));
 RETURN NEW;
END $$;
CREATE TRIGGER category_revision_initial AFTER INSERT ON market_category FOR EACH ROW EXECUTE FUNCTION start_category_revision();
CREATE TRIGGER category_revision_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON category_revision FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
ALTER TABLE market_definition ADD COLUMN version integer NOT NULL DEFAULT 1,
 ADD FOREIGN KEY(category_id,version) REFERENCES category_revision;
