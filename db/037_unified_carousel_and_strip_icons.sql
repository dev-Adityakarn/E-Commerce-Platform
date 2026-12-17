-- Unified Main Carousel (Big Banner + Two Half Banners) & Category Strip Icons

-- 1. Extend home_banner for unified slides
ALTER TABLE home_banner
  ADD COLUMN IF NOT EXISTS slide_type text NOT NULL DEFAULT 'big' CHECK (slide_type IN ('big', 'pair')),
  ADD COLUMN IF NOT EXISTS right_alt_text text,
  ADD COLUMN IF NOT EXISTS right_link_url text,
  ADD COLUMN IF NOT EXISTS right_image_prefix text,
  ADD COLUMN IF NOT EXISTS right_widths integer[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS right_sponsored boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS mobile_is_legacy_2_1 boolean NOT NULL DEFAULT false;

-- 2. Update Category Strip icons to match strip design
UPDATE home_category_strip SET icon = v.icon
FROM (VALUES
  ('Batteries', 'BatteryCharging'),
  ('LiFePO4 BMS', 'Cpu'),
  ('EV Chargers', 'Plug'),
  ('Solar ESS', 'Sun'),
  ('Inverters', 'Zap'),
  ('Soldering', 'Wrench'),
  ('Lighting', 'Lightbulb'),
  ('Notebooks', 'BookOpen'),
  ('Table Lamps', 'LampDesk'),
  ('Drinkware', 'Coffee')
) AS v(label, icon)
WHERE lower(trim(home_category_strip.label)) = lower(trim(v.label));
