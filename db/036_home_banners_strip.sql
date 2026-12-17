-- Home Page Category Strip, Main Banner Carousel, Second Banner Row & RBAC

-- 1. Grant new permission to Super Admin and Catalog Manager
UPDATE rbac_role
SET permissions = (
  SELECT array_agg(DISTINCT perm)
  FROM unnest(permissions || ARRAY['manage_banners_strip']) AS perm
)
WHERE slug IN ('super-admin', 'catalog-manager');

-- 2. Home Banners (Main Carousel & Second Row)
CREATE TABLE IF NOT EXISTS home_banner (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  row_type text NOT NULL CHECK (row_type IN ('main', 'second')),
  internal_name text NOT NULL CHECK (length(trim(internal_name)) BETWEEN 1 AND 120),
  alt_text text NOT NULL CHECK (length(trim(alt_text)) BETWEEN 1 AND 150),
  link_url text,
  desktop_image_prefix text NOT NULL,
  desktop_widths integer[] NOT NULL DEFAULT '{}',
  mobile_image_prefix text,
  mobile_widths integer[] NOT NULL DEFAULT '{}',
  sponsored boolean NOT NULL DEFAULT false,
  visible boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS home_banner_row_sort_idx
  ON home_banner(row_type, sort_order ASC, created_at ASC);

-- 3. Home Category Strip
CREATE TABLE IF NOT EXISTS home_category_strip (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES market_category(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 16),
  icon text,
  visible boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (category_id)
);

CREATE INDEX IF NOT EXISTS home_category_strip_sort_idx
  ON home_category_strip(sort_order ASC, created_at ASC);

-- 4. Idempotent seed of the 10 initial category strip items
INSERT INTO home_category_strip (category_id, label, icon, visible, sort_order)
SELECT
  c.id,
  v.label,
  c.icon,
  true,
  v.ord
FROM (VALUES
  (1, 'Batteries', 'Batteries'),
  (2, 'LiFePO4 BMS', 'LiFePO4 (LFP) BMS'),
  (3, 'EV Chargers', 'EV Chargers & Charging Stations'),
  (4, 'Solar ESS', 'Solar & Energy Storage'),
  (5, 'Inverters', 'Inverters, UPS & Stabilizers'),
  (6, 'Soldering', 'Soldering Irons & Stations'),
  (7, 'Lighting', 'LED Lighting'),
  (8, 'Notebooks', 'Notebooks & Diaries'),
  (9, 'Table Lamps', 'Table Lamps'),
  (10, 'Drinkware', 'Drinkware')
) AS v(ord, label, cat_name)
JOIN market_category c
  ON lower(trim(c.name)) = lower(trim(v.cat_name))
  AND c.deleted_at IS NULL
ON CONFLICT (category_id) DO NOTHING;
