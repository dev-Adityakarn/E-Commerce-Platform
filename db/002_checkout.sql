CREATE TABLE basket(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_hash text NOT NULL, closed boolean NOT NULL DEFAULT false);
CREATE UNIQUE INDEX active_basket ON basket(owner_hash) WHERE NOT closed;
CREATE TABLE basket_line(basket_id uuid REFERENCES basket, offer_id text REFERENCES offer, units int NOT NULL CHECK(units BETWEEN 1 AND 99), PRIMARY KEY(basket_id,offer_id));
CREATE TABLE purchase(id uuid PRIMARY KEY REFERENCES basket, placed_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE seller_order(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), purchase_id uuid NOT NULL REFERENCES purchase, seller_id text NOT NULL REFERENCES seller, seller_name text NOT NULL, UNIQUE(purchase_id,seller_id));
CREATE TABLE purchase_line(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), suborder_id uuid NOT NULL REFERENCES seller_order, offer_id text NOT NULL REFERENCES offer, title text NOT NULL, colour text NOT NULL, units int NOT NULL CHECK(units>0), price_paise int NOT NULL CHECK(price_paise>0), shipping_paise int NOT NULL CHECK(shipping_paise>=0));
CREATE TABLE reservation(line_id uuid NOT NULL REFERENCES purchase_line,warehouse_id text NOT NULL REFERENCES warehouse,units int NOT NULL CHECK(units>0),PRIMARY KEY(line_id,warehouse_id));
