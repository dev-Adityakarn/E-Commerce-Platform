CREATE TABLE demo_attempt(
 id uuid PRIMARY KEY, basket_id uuid NOT NULL REFERENCES basket,
 quote text NOT NULL, accepted_paise bigint NOT NULL CHECK(accepted_paise>0),
 outcome text NOT NULL CHECK(outcome IN ('success','decline','delayed')),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','confirmed','declined','changed')),
 detail text, created_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE UNIQUE INDEX one_open_demo_attempt ON demo_attempt(basket_id) WHERE state='pending';
CREATE INDEX demo_attempt_history ON demo_attempt(basket_id,created_at DESC);
