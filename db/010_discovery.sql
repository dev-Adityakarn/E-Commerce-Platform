CREATE INDEX product_search_text ON product USING gin(to_tsvector('simple',name||' '||description));
CREATE INDEX product_model_lookup ON product_identity(lower(model));
CREATE INDEX product_public_lookup ON product(lower(id));
