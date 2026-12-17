export type PreviewProduct = {
  id: string;
  brand: string;
  title: string;
  specLine: string;
  pricePaise: number;
  mrpPaise?: number;
  priorPricePaise?: number;
  discountPercent?: number;
  bulkHint?: string;
  moq?: number;
  inStock: boolean;
  stockQty: number;
  optionCount?: number;
  options?: { id: string; label: string; pricePaise: number; mrpPaise?: number; stock: number }[];
  image?: string;
  iconFallback?: string;
  stripSlug: string;
  departmentSlug: string;
  href: string;
};

export type PreviewPromoCard = {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  cta: string;
  image: string;
  tone: "blue" | "slate" | "sand";
  href: string;
};

export type VerifiedFooterGroup = {
  id: string;
  heading: string;
  items: { label: string; href: string }[];
};

export const PREVIEW_PROMO_CARDS: PreviewPromoCard[] = [
  {
    id: "promo-folios",
    eyebrow: "Workshop Carry",
    title: "Modular Tech & Cable Folios",
    subtitle: "Organised cases for meters, leads, drives, and tools.",
    cta: "Browse organisers",
    image: "/products/yatra-tech-organiser.webp",
    tone: "blue",
    href: "#rail-workspace",
  },
  {
    id: "promo-lighting",
    eyebrow: "Workspace Lighting",
    title: "Task & Architectural Lamps",
    subtitle: "Anodized steel and metal fixtures for benches.",
    cta: "Explore lighting",
    image: "/catalog-2.webp",
    tone: "slate",
    href: "#rail-ev",
  },
  {
    id: "promo-stationery",
    eyebrow: "Studio Stationery",
    title: "Archival Notebooks & Carry",
    subtitle: "Thread-sewn linen hardcover notebooks and refills.",
    cta: "Shop stationery",
    image: "/catalog-0.webp",
    tone: "sand",
    href: "#rail-workspace",
  },
];

export const PREVIEW_PRODUCTS: PreviewProduct[] = [
  {
    id: "field-notes",
    brand: "Folio Supply",
    title: "Fieldwork A5 Notebook",
    specLine: "192 pp · 100 GSM · A5",
    pricePaise: 79900,
    mrpPaise: 94900,
    priorPricePaise: 89900,
    discountPercent: 11,
    bulkHint: "₹685 each from 25 pcs",
    moq: 1,
    inStock: true,
    stockQty: 42,
    optionCount: 2,
    options: [
      { id: "moss", label: "Forest Moss · A5 Ruled", pricePaise: 79900, mrpPaise: 94900, stock: 24 },
      { id: "clay", label: "Terracotta Clay · A5 Dot Grid", pricePaise: 84900, mrpPaise: 99900, stock: 18 },
    ],
    image: "/catalog-0.webp",
    stripSlug: "notebooks-diaries",
    departmentSlug: "lifestyle",
    href: "/search?q=notebook",
  },
  {
    id: "aangan-light",
    brand: "Aangan Atelier",
    title: "Aangan Steel Desk Lamp",
    specLine: "E27 · Cast Steel · 1.8m",
    pricePaise: 249900,
    mrpPaise: 299900,
    priorPricePaise: 279900,
    discountPercent: 11,
    moq: 1,
    inStock: true,
    stockQty: 14,
    image: "/catalog-2.webp",
    stripSlug: "table-lamps",
    departmentSlug: "home-electrical",
    href: "/categories/table-lamps/1344",
  },
  {
    id: "tara-flask",
    brand: "Tara Craft",
    title: "Tara Steel Bottle",
    specLine: "650 ml · 304 Steel",
    pricePaise: 119900,
    mrpPaise: 149900,
    moq: 1,
    inStock: true,
    stockQty: 36,
    optionCount: 2,
    options: [
      { id: "650ml", label: "650 ml · Slate Mist", pricePaise: 119900, mrpPaise: 149900, stock: 22 },
      { id: "1000ml", label: "1000 ml · Brushed Steel", pricePaise: 144900, mrpPaise: 179900, stock: 14 },
    ],
    image: "/catalog-1.webp",
    stripSlug: "drinkware",
    departmentSlug: "lifestyle",
    href: "/categories/drinkware/1339",
  },
  {
    id: "safar-pack",
    brand: "Safar Works",
    title: "Safar 22L Daypack",
    specLine: "22 L · 16\" Sleeve",
    pricePaise: 319900,
    mrpPaise: 379900,
    moq: 1,
    inStock: true,
    stockQty: 9,
    image: "/catalog-3.webp",
    stripSlug: "notebooks-diaries",
    departmentSlug: "lifestyle",
    href: "/search?q=daypack",
  },
  {
    id: "chhaya-lamp",
    brand: "Chhaya Lighting",
    title: "Chhaya Cordless Lamp",
    specLine: "4000 mAh · 2700K Warm",
    pricePaise: 189900,
    mrpPaise: 229900,
    priorPricePaise: 214900,
    discountPercent: 12,
    moq: 1,
    inStock: true,
    stockQty: 17,
    image: "/products/chhaya-rechargeable-lamp.webp",
    stripSlug: "table-lamps",
    departmentSlug: "home-electrical",
    href: "/categories/table-lamps/1344",
  },
  {
    id: "sutra-desk-mat",
    brand: "Sutra Loom",
    title: "Sutra Felt Desk Mat",
    specLine: "900×400 mm · 4 mm Felt",
    pricePaise: 149900,
    mrpPaise: 179900,
    bulkHint: "₹1,290 each from 15 pcs",
    moq: 2,
    inStock: true,
    stockQty: 28,
    image: "/products/sutra-wool-desk-mat.webp",
    stripSlug: "notebooks-diaries",
    departmentSlug: "lifestyle",
    href: "/categories/notebooks-diaries/1356",
  },
  {
    id: "patra-pencils",
    brand: "Patra Stationery",
    title: "Patra Pencil 12-Pack",
    specLine: "2H–6B · Cedarwood Tin",
    pricePaise: 34900,
    mrpPaise: 42000,
    moq: 5,
    inStock: true,
    stockQty: 80,
    image: "/products/patra-pencil-set.webp",
    stripSlug: "notebooks-diaries",
    departmentSlug: "lifestyle",
    href: "/categories/notebooks-diaries/1356",
  },
  {
    id: "mitti-mug",
    brand: "Mitti Ceramics",
    title: "Mitti Travel Mug",
    specLine: "350 ml · Spill Lock",
    pricePaise: 94900,
    mrpPaise: 114900,
    moq: 1,
    inStock: true,
    stockQty: 25,
    image: "/products/mitti-travel-mug.webp",
    stripSlug: "drinkware",
    departmentSlug: "lifestyle",
    href: "/categories/drinkware/1339",
  },
  {
    id: "yatra-organiser",
    brand: "Safar Works",
    title: "Yatra Tech Folio",
    specLine: "7 Loops · Splash Safe",
    pricePaise: 89900,
    mrpPaise: 109900,
    moq: 1,
    inStock: true,
    stockQty: 16,
    image: "/products/yatra-tech-organiser.webp",
    stripSlug: "led-lighting",
    departmentSlug: "lifestyle",
    href: "/search?q=organiser",
  },
  {
    id: "jyoti-lamp",
    brand: "Aangan Atelier",
    title: "Jyoti Reading Lamp",
    specLine: "8 W · CRI 95+ Clamp",
    pricePaise: 169900,
    mrpPaise: 199900,
    moq: 1,
    inStock: false,
    stockQty: 0,
    image: "/products/jyoti-reading-lamp.webp",
    stripSlug: "led-lighting",
    departmentSlug: "home-electrical",
    href: "/categories/led-lighting/1318",
  },
  {
    id: "lfp-prismatic-100ah",
    brand: "VidyutCell",
    title: "3.2V 100Ah LFP Cell",
    specLine: "3.2V · 100Ah · 4000 Cyc",
    pricePaise: 465000,
    mrpPaise: 540000,
    bulkHint: "₹4,250 each from 16 pcs",
    moq: 4,
    inStock: true,
    stockQty: 64,
    image: "",
    iconFallback: "BatteryCharging",
    stripSlug: "batteries",
    departmentSlug: "ev-battery",
    href: "/categories/batteries/1001",
  },
  {
    id: "samsung-18650-29e",
    brand: "Samsung SDI",
    title: "Samsung 18650 Cell",
    specLine: "3.65V · 2850mAh · 8.2A",
    pricePaise: 24500,
    mrpPaise: 29500,
    bulkHint: "₹215 each from 100 pcs",
    moq: 10,
    inStock: true,
    stockQty: 240,
    image: "",
    iconFallback: "BatteryCharging",
    stripSlug: "batteries",
    departmentSlug: "ev-battery",
    href: "/categories/batteries/1001",
  },
  {
    id: "daly-bms-16s",
    brand: "DALY",
    title: "DALY 16S 48V BMS",
    specLine: "48V · 100A · Bluetooth",
    pricePaise: 429900,
    mrpPaise: 519900,
    bulkHint: "₹3,890 each from 10 pcs",
    moq: 1,
    inStock: true,
    stockQty: 19,
    optionCount: 2,
    options: [
      { id: "60a", label: "16S · 60A Common Port", pricePaise: 329900, mrpPaise: 399900, stock: 12 },
      { id: "100a", label: "16S · 100A Common Port", pricePaise: 429900, mrpPaise: 519900, stock: 19 },
    ],
    image: "",
    iconFallback: "Cpu",
    stripSlug: "lifepo4-bms",
    departmentSlug: "ev-battery",
    href: "/categories/lifepo4-bms/1045",
  },
  {
    id: "ev-charger-60v",
    brand: "VoltEdge",
    title: "67.2V 10A EV Charger",
    specLine: "67.2V · 10A · SB50 Plug",
    pricePaise: 289000,
    mrpPaise: 335000,
    moq: 1,
    inStock: true,
    stockQty: 22,
    image: "",
    iconFallback: "Plug",
    stripSlug: "ev-chargers",
    departmentSlug: "ev-battery",
    href: "/categories/ev-chargers/1197",
  },
  {
    id: "mppt-solar-5kw",
    brand: "SuryaGrid",
    title: "5kVA Solar MPPT",
    specLine: "48V · 5000W · 80A MPPT",
    pricePaise: 3250000,
    mrpPaise: 3690000,
    moq: 1,
    inStock: true,
    stockQty: 6,
    image: "",
    iconFallback: "Sun",
    stripSlug: "solar-energy-storage",
    departmentSlug: "solar-power-backup",
    href: "/categories/solar-energy-storage/1216",
  },
  {
    id: "pure-sine-ups-2kva",
    brand: "KiranPower",
    title: "2kVA Pure Sine UPS",
    specLine: "24V · Copper Wound",
    pricePaise: 1480000,
    mrpPaise: 1690000,
    moq: 1,
    inStock: true,
    stockQty: 11,
    image: "",
    iconFallback: "Zap",
    stripSlug: "inverters-ups-stabilizers",
    departmentSlug: "solar-power-backup",
    href: "/categories/inverters-ups-stabilizers/1249",
  },
  {
    id: "t12-soldering-station",
    brand: "Yantrik Bench",
    title: "T12 Solder Station",
    specLine: "72W · OLED · 480 °C",
    pricePaise: 315000,
    mrpPaise: 375000,
    moq: 1,
    inStock: true,
    stockQty: 15,
    image: "",
    iconFallback: "Wrench",
    stripSlug: "soldering-irons-stations",
    departmentSlug: "home-electrical",
    href: "/categories/soldering-irons-stations/1331",
  },
  {
    id: "kaveri-carafe",
    brand: "Kaveri Glass",
    title: "Kaveri Glass Carafe",
    specLine: "850 ml · Borosilicate",
    pricePaise: 98000,
    mrpPaise: 119000,
    moq: 1,
    inStock: true,
    stockQty: 21,
    image: "/products/kaveri-glass-carafe.webp",
    stripSlug: "drinkware",
    departmentSlug: "lifestyle",
    href: "/categories/drinkware/1339",
  },
];

export const PREVIEW_BRANDS = [
  { id: "b-folio", name: "Folio Supply", tagline: "Archival stationery & notebooks", href: "/search?brand=folio-supply" },
  { id: "b-daly", name: "DALY", tagline: "Smart LiFePO4 & NMC BMS units", href: "/search?q=DALY" },
  { id: "b-aangan", name: "Aangan Atelier", tagline: "Task & reading steel lamps", href: "/categories/table-lamps/1344" },
  { id: "b-tara", name: "Tara Craft", tagline: "Vacuum insulated drinkware", href: "/categories/drinkware/1339" },
  { id: "b-safar", name: "Safar Works", tagline: "Weatherproof packs & folios", href: "/search?q=Safar" },
  { id: "b-suryagrid", name: "SuryaGrid", tagline: "Hybrid solar & MPPT inverters", href: "/categories/solar-energy-storage/1216" },
];

export const PREVIEW_TRUST_ITEMS = [
  {
    id: "tr-1",
    icon: "FileCheck2",
    title: "Technical Specs Reviewed",
    desc: "Listings include core dimensions, voltage, and key SKU specifications upfront.",
  },
  {
    id: "tr-2",
    icon: "BadgeIndianRupee",
    title: "Upfront Delivered Pricing",
    desc: "Unit pricing and India-wide delivery charges shown before adding to cart.",
  },
  {
    id: "tr-3",
    icon: "Building2",
    title: "Verified Seller Catalogs",
    desc: "Compare manufacturers and wholesale sellers side by side on each product.",
  },
  {
    id: "tr-4",
    icon: "ShieldCheck",
    title: "Consistent Order Totals",
    desc: "Fixed quotation support and server-checked pricing prior to checkout.",
  },
];

export const VERIFIED_FOOTER_COLUMNS: VerifiedFooterGroup[] = [
  {
    id: "shop",
    heading: "SHOP",
    items: [
      { label: "All categories", href: "/categories" },
      { label: "Search catalog", href: "/search" },
      { label: "Shopping cart", href: "/cart" },
      { label: "Your orders", href: "/orders" },
    ],
  },
  {
    id: "transparency",
    heading: "MARKETPLACE INFO",
    items: [
      { label: "How we rank search results", href: "/how-we-rank-search-results" },
      { label: "Sitemap", href: "/sitemap.xml" },
    ],
  },
];

export const PLANNED_MISSING_FOOTER_PAGES = [
  "Contact Us (/contact)",
  "About FolioSupply (/about)",
  "Shipping across India (/shipping)",
  "Cancellation & Returns Policy (/returns-policy)",
  "Terms Of Use (/terms)",
  "Privacy Policy (/privacy)",
  "Become a Seller (/sell)",
];
