CREATE SEQUENCE IF NOT EXISTS category_number_seq START WITH 1001;

CREATE TABLE IF NOT EXISTS home_page_group (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (length(trim(name)) BETWEEN 2 AND 80),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE market_category DROP CONSTRAINT IF EXISTS market_category_name_key;
ALTER TABLE market_category DROP CONSTRAINT IF EXISTS market_category_name_check;
ALTER TABLE market_category
  ADD CONSTRAINT market_category_name_check CHECK (length(trim(name)) BETWEEN 2 AND 120);

ALTER TABLE market_category
  ADD COLUMN IF NOT EXISTS category_number integer UNIQUE,
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS level integer,
  ADD COLUMN IF NOT EXISTS group_id uuid REFERENCES home_page_group(id),
  ADD COLUMN IF NOT EXISTS show_on_home boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS visible boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS icon text,
  ADD COLUMN IF NOT EXISTS short_description text,
  ADD COLUMN IF NOT EXISTS page_title_override text,
  ADD COLUMN IF NOT EXISTS meta_title text,
  ADD COLUMN IF NOT EXISTS meta_description text,
  ADD COLUMN IF NOT EXISTS intro_text text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS filters jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS related_category_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE market_category
  ALTER COLUMN category_number SET DEFAULT nextval('category_number_seq');

CREATE OR REPLACE FUNCTION sql_slugify(input text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(
    nullif(
      trim(both '-' from regexp_replace(
        regexp_replace(
          regexp_replace(lower(regexp_replace(coalesce(input, ''), '\([^)]*\)', ' ', 'g')), '/', ' ', 'g'),
          '[^a-z0-9\s-]', '', 'g'
        ),
        '[\s-]+', '-', 'g'
      )),
      ''
    ),
    'item'
  );
$$;

-- Backfill slug and level on existing market_category rows (tree numbers 1001..1359 assigned by seed script)
WITH RECURSIVE cat_tree AS (
  SELECT id, parent, 1 AS lvl FROM market_category WHERE parent IS NULL
  UNION ALL
  SELECT c.id, c.parent, t.lvl + 1 FROM market_category c JOIN cat_tree t ON t.id = c.parent
)
UPDATE market_category m
SET
  slug = coalesce(nullif(m.slug, ''), sql_slugify(m.name)),
  level = coalesce(m.level, LEAST(3, t.lvl))
FROM cat_tree t
WHERE m.id = t.id;

ALTER TABLE market_category
  ALTER COLUMN slug SET NOT NULL,
  ALTER COLUMN level SET NOT NULL;

ALTER TABLE market_category DROP CONSTRAINT IF EXISTS market_category_level_check;
ALTER TABLE market_category
  ADD CONSTRAINT market_category_level_check CHECK (level BETWEEN 1 AND 3);

CREATE UNIQUE INDEX IF NOT EXISTS market_category_sibling_slug_uq
  ON market_category (parent, slug) NULLS NOT DISTINCT
  WHERE deleted_at IS NULL;

CREATE OR REPLACE FUNCTION ensure_category_defaults() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  parent_level integer;
BEGIN
  IF NEW.category_number IS NULL THEN
    NEW.category_number := nextval('category_number_seq');
  END IF;
  IF NEW.slug IS NULL OR trim(NEW.slug) = '' THEN
    NEW.slug := sql_slugify(NEW.name);
  END IF;
  IF NEW.parent IS NULL THEN
    NEW.level := 1;
  ELSE
    SELECT level INTO parent_level FROM market_category WHERE id = NEW.parent;
    IF parent_level IS NULL THEN
      RAISE EXCEPTION 'Parent category does not exist';
    END IF;
    IF parent_level >= 3 THEN
      RAISE EXCEPTION 'Categories cannot exceed 3 levels';
    END IF;
    NEW.level := parent_level + 1;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS market_category_defaults ON market_category;
CREATE TRIGGER market_category_defaults
  BEFORE INSERT ON market_category
  FOR EACH ROW EXECUTE FUNCTION ensure_category_defaults();

CREATE TABLE IF NOT EXISTS category_redirect (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid REFERENCES market_category(id) ON DELETE SET NULL,
  source_number integer,
  source_slug text,
  source_legacy_id uuid,
  target_category_id uuid REFERENCES market_category(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS category_redirect_num_idx ON category_redirect(source_number, source_slug);
CREATE INDEX IF NOT EXISTS category_redirect_legacy_idx ON category_redirect(source_legacy_id);

-- Accounts, sessions, password resets, rate limiting, and RBAC
CREATE TABLE IF NOT EXISTS user_account (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  email text NOT NULL,
  mobile text NOT NULL CHECK (length(trim(mobile)) BETWEEN 7 AND 20),
  password_hash text NOT NULL,
  seller_id text REFERENCES seller(id),
  session_version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS user_account_email_uq ON user_account (lower(email));

CREATE TABLE IF NOT EXISTS user_session (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  session_version integer NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_session_account_idx ON user_session(account_id);

CREATE TABLE IF NOT EXISTS password_reset_token (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS password_reset_account_idx ON password_reset_token(account_id);

CREATE TABLE IF NOT EXISTS auth_rate_limit (
  bucket_key text PRIMARY KEY,
  attempts integer NOT NULL DEFAULT 0,
  window_started_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rbac_role (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (length(trim(name)) BETWEEN 2 AND 80),
  slug text NOT NULL UNIQUE,
  permissions text[] NOT NULL,
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rbac_user_role (
  account_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES rbac_role(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES user_account(id) ON DELETE SET NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, role_id)
);

-- Link customer account carts & orders without disturbing anonymous guest carts
ALTER TABLE basket ADD COLUMN IF NOT EXISTS account_id uuid REFERENCES user_account(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS active_account_basket ON basket(account_id) WHERE NOT closed AND account_id IS NOT NULL;
ALTER TABLE purchase ADD COLUMN IF NOT EXISTS account_id uuid REFERENCES user_account(id) ON DELETE SET NULL;

-- Product extensions (URL codes, slugs, multi-category, pricing, specs, workflow status, media, redirects)
CREATE OR REPLACE FUNCTION generate_product_code_10() RETURNS text LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  chars constant text := '23456789abcdefghjkmnpqrstuvwxyz';
  res text := '';
  i integer;
BEGIN
  FOR i IN 1..10 LOOP
    res := res || substr(chars, 1 + floor(random() * length(chars))::integer, 1);
  END LOOP;
  RETURN res;
END $$;

ALTER TABLE product
  ADD COLUMN IF NOT EXISTS code text UNIQUE,
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS primary_category_id uuid REFERENCES market_category(id),
  ADD COLUMN IF NOT EXISTS seller_id text REFERENCES seller(id),
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES user_account(id),
  ADD COLUMN IF NOT EXISTS brand text,
  ADD COLUMN IF NOT EXISTS description_html text,
  ADD COLUMN IF NOT EXISTS mrp_paise integer CHECK (mrp_paise IS NULL OR mrp_paise > 0),
  ADD COLUMN IF NOT EXISTS price_paise integer CHECK (price_paise IS NULL OR price_paise > 0),
  ADD COLUMN IF NOT EXISTS stock_qty integer NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  ADD COLUMN IF NOT EXISTS sku text,
  ADD COLUMN IF NOT EXISTS specs jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'Live' CHECK (status IN ('Draft', 'Pending review', 'Live', 'Rejected', 'Archived')),
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

UPDATE product
SET
  code = coalesce(code, generate_product_code_10()),
  slug = coalesce(nullif(slug, ''), left(sql_slugify(name), 60))
WHERE code IS NULL OR slug IS NULL;

CREATE OR REPLACE FUNCTION ensure_product_defaults() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  candidate text;
BEGIN
  IF NEW.code IS NULL OR trim(NEW.code) = '' THEN
    LOOP
      candidate := generate_product_code_10();
      EXIT WHEN NOT EXISTS (SELECT 1 FROM product WHERE code = candidate);
    END LOOP;
    NEW.code := candidate;
  END IF;
  IF NEW.slug IS NULL OR trim(NEW.slug) = '' THEN
    NEW.slug := left(sql_slugify(NEW.name), 60);
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS product_defaults ON product;
CREATE TRIGGER product_defaults
  BEFORE INSERT ON product
  FOR EACH ROW EXECUTE FUNCTION ensure_product_defaults();

CREATE TABLE IF NOT EXISTS product_additional_category (
  product_id text NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES market_category(id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, category_id)
);

CREATE TABLE IF NOT EXISTS product_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id text NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  key_400 text NOT NULL,
  key_800 text NOT NULL,
  key_1600 text NOT NULL,
  alt_text text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS product_media_product_idx ON product_media(product_id, sort_order);

CREATE TABLE IF NOT EXISTS product_url_redirect (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_path text NOT NULL UNIQUE,
  product_id text NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_activity_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid,
  actor_email text NOT NULL,
  actor_name text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_activity_created_idx ON admin_activity_log(created_at DESC);
CREATE INDEX IF NOT EXISTS admin_activity_actor_idx ON admin_activity_log(actor_email, action);

DROP TRIGGER IF EXISTS admin_activity_immutable ON admin_activity_log;
CREATE TRIGGER admin_activity_immutable
  BEFORE UPDATE OR DELETE OR TRUNCATE ON admin_activity_log
  FOR EACH STATEMENT EXECUTE FUNCTION reject_fixture_rewrite();
