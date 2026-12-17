-- Phase 2: Product richness, Brands, Search engine (pg_trgm/unaccent), Compliance & Filters

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- 1. Seller compliance profile (Change 5: India E-Commerce Rules)
ALTER TABLE seller
  ADD COLUMN IF NOT EXISTS business_name text,
  ADD COLUMN IF NOT EXISTS full_address text,
  ADD COLUMN IF NOT EXISTS customer_care_phone text,
  ADD COLUMN IF NOT EXISTS customer_care_email text,
  ADD COLUMN IF NOT EXISTS website text,
  ADD COLUMN IF NOT EXISTS gstin text,
  ADD COLUMN IF NOT EXISTS msme_number text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

UPDATE seller
SET
  business_name = COALESCE(NULLIF(business_name, ''), name),
  updated_at = now()
WHERE business_name IS NULL;

-- 2. Brands (Change 6)
CREATE TABLE IF NOT EXISTS brand (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  slug text NOT NULL UNIQUE,
  logo_key text,
  country text,
  website text,
  status text NOT NULL DEFAULT 'Approved' CHECK (status IN ('Approved', 'Pending')),
  created_by uuid REFERENCES user_account(id) ON DELETE SET NULL,
  approved_by uuid REFERENCES user_account(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS brand_lower_name_uq ON brand (lower(trim(name)));

-- 3. Categories extensions: title template + filter key_spec/spec_group defaults
ALTER TABLE market_category
  ADD COLUMN IF NOT EXISTS title_template text NOT NULL DEFAULT '';

-- Upgrade filters JSONB entries on existing categories to guarantee filterable, key_spec, spec_group keys
UPDATE market_category
SET filters = COALESCE((
  SELECT jsonb_agg(
    jsonb_build_object(
      'name', elem->>'name',
      'type', elem->>'type',
      'options', COALESCE(elem->'options', '[]'::jsonb),
      'unit', elem->'unit',
      'filterable', COALESCE((elem->>'filterable')::boolean, true),
      'key_spec', COALESCE((elem->>'key_spec')::boolean, ordinality <= 4),
      'spec_group', COALESCE(
        NULLIF(elem->>'spec_group', ''),
        CASE
          WHEN lower(elem->>'name') ~ '(voltage|current|power|watt|capacity|series|port|communication|automation|amp)' THEN 'Electrical'
          WHEN lower(elem->>'name') ~ '(cert|bis|ais|ul|ce)' THEN 'Certifications'
          WHEN lower(elem->>'name') ~ '(weight|dimension|size|connector|material)' THEN 'Physical'
          ELSE 'General'
        END
      )
    )
    ORDER BY ordinality
  )
  FROM jsonb_array_elements(filters) WITH ORDINALITY AS t(elem, ordinality)
), '[]'::jsonb)
WHERE jsonb_typeof(filters) = 'array' AND jsonb_array_length(filters) > 0;

-- 4. Product rich catalog, compliance & search columns (Change 1, 3, 4, 5)
ALTER TABLE product
  ADD COLUMN IF NOT EXISTS brand_id uuid REFERENCES brand(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS mpn text,
  ADD COLUMN IF NOT EXISTS gtin text,
  ADD COLUMN IF NOT EXISTS moq integer NOT NULL DEFAULT 1 CHECK (moq >= 1),
  ADD COLUMN IF NOT EXISTS key_features text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS in_the_box text,
  ADD COLUMN IF NOT EXISTS warranty_period text,
  ADD COLUMN IF NOT EXISTS warranty_terms text,
  ADD COLUMN IF NOT EXISTS return_policy text,
  ADD COLUMN IF NOT EXISTS delivery_info text,
  ADD COLUMN IF NOT EXISTS generic_name text,
  ADD COLUMN IF NOT EXISTS manufacturer_name text,
  ADD COLUMN IF NOT EXISTS manufacturer_address text,
  ADD COLUMN IF NOT EXISTS packer_importer_name text,
  ADD COLUMN IF NOT EXISTS packer_importer_address text,
  ADD COLUMN IF NOT EXISTS is_imported boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS country_of_origin text,
  ADD COLUMN IF NOT EXISTS net_quantity text,
  ADD COLUMN IF NOT EXISTS consumer_care text,
  ADD COLUMN IF NOT EXISTS mfg_month_year text,
  ADD COLUMN IF NOT EXISTS certifications text,
  ADD COLUMN IF NOT EXISTS hsn_code text,
  ADD COLUMN IF NOT EXISTS gst_rate numeric(5,2),
  ADD COLUMN IF NOT EXISTS datasheet_key text,
  ADD COLUMN IF NOT EXISTS datasheet_name text,
  ADD COLUMN IF NOT EXISTS source_links text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS specs_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS verified_by uuid REFERENCES user_account(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS meta_title text,
  ADD COLUMN IF NOT EXISTS meta_description text,
  ADD COLUMN IF NOT EXISTS is_legacy_live boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS search_norm text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS search_compact text NOT NULL DEFAULT '';

-- Mark currently live starter products as grandfathered legacy live items so storefront remains intact
UPDATE product SET is_legacy_live = true WHERE status = 'Live';

-- Backfill brand rows from distinct existing product.brand strings
INSERT INTO brand (name, slug, status)
SELECT DISTINCT
  trim(p.brand) AS name,
  sql_slugify(p.brand) AS slug,
  'Approved'
FROM product p
WHERE p.brand IS NOT NULL AND trim(p.brand) <> ''
ON CONFLICT DO NOTHING;

INSERT INTO brand (name, slug, status)
VALUES ('Folio Supply', 'folio-supply', 'Approved')
ON CONFLICT DO NOTHING;

UPDATE product p
SET brand_id = b.id
FROM brand b
WHERE p.brand_id IS NULL
  AND p.brand IS NOT NULL
  AND trim(p.brand) <> ''
  AND lower(trim(b.name)) = lower(trim(p.brand));

-- Convert product.search_text from rigid GENERATED column to app-maintained weighted tsvector
DROP INDEX IF EXISTS product_search_text;
ALTER TABLE product DROP COLUMN IF EXISTS search_text;
ALTER TABLE product ADD COLUMN search_text tsvector NOT NULL DEFAULT ''::tsvector;
CREATE INDEX IF NOT EXISTS product_search_text ON product USING gin(search_text);
CREATE INDEX IF NOT EXISTS product_search_norm_trgm_idx ON product USING gin(search_norm gin_trgm_ops);
CREATE INDEX IF NOT EXISTS product_search_compact_trgm_idx ON product USING gin(search_compact gin_trgm_ops);

-- Product media dimension & placeholder flags
ALTER TABLE product_media
  ADD COLUMN IF NOT EXISTS width integer,
  ADD COLUMN IF NOT EXISTS height integer,
  ADD COLUMN IF NOT EXISTS is_placeholder boolean NOT NULL DEFAULT false;

-- 5. Price history (Change 1 & Change 5: lowest prior 30-day price discount rule)
CREATE TABLE IF NOT EXISTS product_price_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id text NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  price_paise integer NOT NULL CHECK (price_paise > 0),
  mrp_paise integer CHECK (mrp_paise IS NULL OR mrp_paise > 0),
  changed_by uuid REFERENCES user_account(id) ON DELETE SET NULL,
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS product_price_history_prod_idx
  ON product_price_history(product_id, recorded_at DESC);

INSERT INTO product_price_history (product_id, price_paise, mrp_paise)
SELECT
  p.id,
  COALESCE(p.price_paise, (SELECT MIN(o.price_paise) FROM variant v JOIN offer o ON o.variant_id = v.id WHERE v.product_id = p.id)),
  p.mrp_paise
FROM product p
WHERE COALESCE(p.price_paise, (SELECT MIN(o.price_paise) FROM variant v JOIN offer o ON o.variant_id = v.id WHERE v.product_id = p.id)) IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM product_price_history h WHERE h.product_id = p.id);

-- 6. Privacy-safe 30-day rolling popularity counters (Change 3)
CREATE TABLE IF NOT EXISTS product_stat_daily (
  product_id text NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  stat_date date NOT NULL DEFAULT CURRENT_DATE,
  views integer NOT NULL DEFAULT 0,
  add_to_cart integer NOT NULL DEFAULT 0,
  PRIMARY KEY (product_id, stat_date)
);

-- 7. Search Settings, Vocabulary Tokens & Search Analytics (Change 3 & Change 6)
CREATE TABLE IF NOT EXISTS search_synonym (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_label text NOT NULL CHECK (length(trim(group_label)) BETWEEN 2 AND 120),
  terms text[] NOT NULL CHECK (array_length(terms, 1) >= 2),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO search_synonym (group_label, terms)
SELECT v.group_label, v.terms
FROM (VALUES
  ('LFP / LiFePO4', ARRAY['LFP', 'LiFePO4', 'lithium iron phosphate']),
  ('NMC / Li-ion', ARRAY['NMC', 'Li-ion', 'lithium ion']),
  ('E-Rickshaw', ARRAY['e-rickshaw', 'erickshaw', 'toto', 'battery rickshaw']),
  ('BMS', ARRAY['BMS', 'battery management system']),
  ('Spot Welder', ARRAY['spot welder', 'spot welding machine']),
  ('Spot Welding Needle', ARRAY['spot welding needle', 'spot welding electrode']),
  ('Geyser', ARRAY['geyser', 'water heater']),
  ('MCB', ARRAY['MCB', 'miniature circuit breaker']),
  ('Solar Panel', ARRAY['solar panel', 'solar module', 'PV module']),
  ('Electric Cycle', ARRAY['electric cycle', 'e-cycle']),
  ('EV Charger', ARRAY['EV charger', 'electric vehicle charger'])
) AS v(group_label, terms)
WHERE NOT EXISTS (
  SELECT 1 FROM search_synonym s WHERE lower(s.group_label) = lower(v.group_label)
);

CREATE TABLE IF NOT EXISTS search_correction (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wrong_term text NOT NULL,
  corrected_term text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS search_correction_wrong_uq
  ON search_correction (lower(trim(wrong_term)));

INSERT INTO search_correction (wrong_term, corrected_term)
VALUES
  ('18560', '18650'),
  ('21070', '21700')
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS search_vocabulary_token (
  token text PRIMARY KEY,
  compact_token text NOT NULL,
  doc_freq integer NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS search_vocab_trgm_idx
  ON search_vocabulary_token USING gin(token gin_trgm_ops);

CREATE TABLE IF NOT EXISTS search_query_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  raw_query text NOT NULL,
  normalized_query text NOT NULL,
  result_count integer NOT NULL DEFAULT 0,
  clicked_product_id text REFERENCES product(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS search_query_log_created_idx
  ON search_query_log(created_at DESC);
CREATE INDEX IF NOT EXISTS search_query_log_norm_idx
  ON search_query_log(normalized_query, created_at DESC);

-- Initial baseline search index population for existing products
UPDATE product p
SET
  search_norm = lower(unaccent(concat_ws(' ', p.name, p.brand, p.mpn, p.sku, c.name, p.description))),
  search_compact = regexp_replace(lower(unaccent(concat_ws(' ', p.mpn, p.sku, p.name))), '[^a-z0-9]+', '', 'g'),
  search_text = (
    setweight(to_tsvector('simple', unaccent(COALESCE(p.mpn, '') || ' ' || COALESCE(p.name, ''))), 'A') ||
    setweight(to_tsvector('simple', unaccent(COALESCE(p.brand, '') || ' ' || COALESCE(c.name, ''))), 'B') ||
    setweight(to_tsvector('simple', unaccent(COALESCE(p.specs::text, ''))), 'C') ||
    setweight(to_tsvector('simple', unaccent(COALESCE(p.description, ''))), 'D')
  )
FROM market_category c
WHERE c.id IS NOT DISTINCT FROM p.primary_category_id;

-- 8. Grant new admin permissions to Super Admin and Catalog Manager
UPDATE rbac_role
SET permissions = (
  SELECT array_agg(DISTINCT perm)
  FROM unnest(permissions || ARRAY['manage_brands', 'manage_search_settings']) AS perm
)
WHERE slug IN ('super-admin', 'catalog-manager');
