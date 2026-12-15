ALTER TABLE product ADD COLUMN search_text tsvector GENERATED ALWAYS AS
 (to_tsvector('simple'::regconfig,name||' '||description)) STORED;
DROP INDEX product_search_text;
CREATE INDEX product_search_text ON product USING gin(search_text);
