/**
 * Concise storefront display labels for categories.
 * Keeps canonical database category names, slugs, IDs, and URLs untouched.
 */

const CATEGORY_DISPLAY_OVERRIDES_BY_SLUG: Record<string, string> = {
  bms: "Battery BMS",
  "battery-pack-components": "Pack Components",
  "battery-manufacturing-machines": "Battery Machines",
  "battery-testing-equipment": "Battery Testing",
  "ev-parts": "EV Parts",
  "ev-chargers": "EV Chargers",
  "solar-energy-storage": "Solar & ESS",
  "inverters-ups-stabilizers": "Inverters & UPS",
  "home-kitchen-appliances": "Home Appliances",
  "electrical-supplies-lighting": "Electrical & Lighting",
  "tools-workshop-equipment": "Tools & Workshop",
  "stationery-office-supplies": "Stationery & Office",
  "lifepo4-bms": "LiFePO4 BMS",
  "li-ion-bms": "Li-ion BMS",
  "soldering-irons-stations": "Soldering",
  "led-lighting": "Lighting",
  "notebooks-diaries": "Notebooks",
};

const CATEGORY_DISPLAY_OVERRIDES_BY_NAME: Record<string, string> = {
  "BMS (Battery Management Systems)": "Battery BMS",
  "Battery Pack Components & Materials": "Pack Components",
  "Battery Manufacturing Machines": "Battery Machines",
  "Battery Testing Equipment": "Battery Testing",
  "EV Parts & Components": "EV Parts",
  "EV Chargers & Charging Stations": "EV Chargers",
  "Solar & Energy Storage": "Solar & ESS",
  "Inverters, UPS & Stabilizers": "Inverters & UPS",
  "Home & Kitchen Appliances": "Home Appliances",
  "Electrical Supplies & Lighting": "Electrical & Lighting",
  "Tools & Workshop Equipment": "Tools & Workshop",
  "Stationery & Office Supplies": "Stationery & Office",
  "LiFePO4 (LFP) BMS": "LiFePO4 BMS",
  "Li-ion (NMC) BMS": "Li-ion BMS",
  "Soldering Irons & Stations": "Soldering",
  "LED Lighting": "Lighting",
  "Notebooks & Diaries": "Notebooks",
};

export function formatConciseCategoryName(name: string, slug?: string | null): string {
  const cleanSlug = typeof slug === "string" ? slug.trim().toLowerCase() : "";
  if (cleanSlug && CATEGORY_DISPLAY_OVERRIDES_BY_SLUG[cleanSlug]) {
    return CATEGORY_DISPLAY_OVERRIDES_BY_SLUG[cleanSlug];
  }
  const cleanName = String(name || "").trim();
  if (CATEGORY_DISPLAY_OVERRIDES_BY_NAME[cleanName]) {
    return CATEGORY_DISPLAY_OVERRIDES_BY_NAME[cleanName];
  }
  if (cleanName.length <= 24) {
    return cleanName;
  }
  const withoutParens = cleanName.replace(/\s*\([^)]*\)/g, "").trim();
  if (withoutParens.length <= 24) {
    return withoutParens;
  }
  return withoutParens
    .replace(/\s+&\s+Materials$/i, "")
    .replace(/\s+&\s+Accessories$/i, "")
    .replace(/\s+Equipment$/i, "")
    .trim();
}
