CREATE TABLE product (id text PRIMARY KEY, name text NOT NULL, description text NOT NULL);
CREATE TABLE variant (id text PRIMARY KEY, product_id text NOT NULL REFERENCES product, colour text NOT NULL, UNIQUE(product_id,colour));
CREATE TABLE seller (id text PRIMARY KEY, name text NOT NULL, kind text NOT NULL CHECK(kind IN ('first_party','third_party')));
CREATE UNIQUE INDEX single_store ON seller(kind) WHERE kind='first_party';
CREATE TABLE offer (
 id text PRIMARY KEY, variant_id text NOT NULL REFERENCES variant, seller_id text NOT NULL REFERENCES seller,
 merchant_sku text NOT NULL, condition text NOT NULL CHECK(condition IN ('new','like_new')),
 price_paise integer NOT NULL CHECK(price_paise>0), shipping_paise integer NOT NULL CHECK(shipping_paise>=0),
 eta_min integer NOT NULL CHECK(eta_min>0), eta_max integer NOT NULL CHECK(eta_max>=eta_min),
 UNIQUE(seller_id,merchant_sku), UNIQUE(id,seller_id)
);
CREATE TABLE warehouse (id text PRIMARY KEY, seller_id text NOT NULL REFERENCES seller, UNIQUE(id,seller_id));
CREATE TABLE stock (offer_id text NOT NULL, warehouse_id text NOT NULL, seller_id text NOT NULL,
 quantity integer NOT NULL CHECK(quantity>=0), PRIMARY KEY(offer_id,warehouse_id),
 FOREIGN KEY(offer_id,seller_id) REFERENCES offer(id,seller_id),
 FOREIGN KEY(warehouse_id,seller_id) REFERENCES warehouse(id,seller_id));
