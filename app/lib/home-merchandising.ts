import type { ProductCardData } from "../components/product-card";
import { formatConciseCategoryName } from "./category-display";
import type { FooterCategory } from "../storefront-footer";

export type HomeLiveProductRecord = ProductCardData & {
  brandSlug?: string | null;
  category_id?: string | null;
  category_name?: string | null;
  category_slug?: string | null;
  category_number?: number | null;
  group_id?: string | null;
  group_name?: string | null;
};

export type FeaturedCollectionCard = {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  image: string;
  imageAlt: string;
  href: string;
  tone: "blue" | "slate" | "sand";
};

export type ShopCategoryTileItem = {
  id: string;
  name: string;
  displayName: string;
  href: string;
  icon: string | null;
};

export type HomeProductRailData = {
  id: string;
  title: string;
  subtitle?: string;
  seeAllHref?: string;
  products: ProductCardData[];
};

export type BudgetBucketData = {
  id: string;
  label: string;
  maxRupees: number;
  maxPaise: number;
  seeAllHref: string;
  products: ProductCardData[];
};

export type HomeBrandTileItem = {
  id: string;
  name: string;
  slug: string;
  liveCount: number;
  sampleCategoryName: string;
  href: string;
};

export type HomeTrustItem = {
  id: string;
  icon: "FileCheck2" | "BadgeIndianRupee" | "Building2" | "ShieldCheck";
  title: string;
  desc: string;
};

export const HOME_TRUST_ITEMS: HomeTrustItem[] = [
  {
    id: "specs-reviewed",
    icon: "FileCheck2",
    title: "Technical Specs Reviewed",
    desc: "Listings include core dimensions, materials, and SKU specifications upfront.",
  },
  {
    id: "delivered-pricing",
    icon: "BadgeIndianRupee",
    title: "Upfront Delivered Pricing",
    desc: "Unit pricing and India-wide delivery charges shown before adding to cart.",
  },
  {
    id: "verified-sellers",
    icon: "Building2",
    title: "Verified Seller Catalogs",
    desc: "Compare approved seller offers side by side on multi-offer listings.",
  },
  {
    id: "consistent-totals",
    icon: "ShieldCheck",
    title: "Server-Checked Order Totals",
    desc: "Live offer availability and tax totals are verified again at checkout.",
  },
];

type CategoryGroupInput = {
  id: string;
  name: string;
  categories: {
    id: string;
    name: string;
    slug?: string;
    href: string;
    icon?: string | null;
  }[];
};

function findCategoryHref(
  groups: CategoryGroupInput[],
  slugOrFallback: string,
  fallbackHref: string,
): string {
  for (const g of groups) {
    for (const c of g.categories) {
      if (c.slug === slugOrFallback || c.href.includes(`/${slugOrFallback}/`)) {
        return c.href;
      }
    }
  }
  return fallbackHref;
}

/**
 * Builds up to 3 featured collection promo cards backed strictly by live
 * products/categories and verified local assets (no fabricated savings claims).
 */
export function buildFeaturedCollections(
  liveProducts: HomeLiveProductRecord[],
  categorySections: CategoryGroupInput[],
): FeaturedCollectionCard[] {
  const byId = new Map(liveProducts.map((p) => [p.id, p]));
  const notebooks = byId.get("field-notes");
  const lamps = byId.get("aangan-light");
  const bottle = byId.get("tara-flask");
  const pack = byId.get("safar-pack");
  const bms = liveProducts.find((p) => p.category_slug === "li-ion-bms" || p.brand === "DALY");

  const cards: FeaturedCollectionCard[] = [];

  if (bms || pack) {
    const focus = bms || pack!;
    cards.push({
      id: "featured-electronics-carry",
      eyebrow: bms ? "Battery Management" : "Everyday Carry",
      title: bms ? "Smart BMS Controllers" : "Safar Work Daypacks",
      subtitle: bms
        ? "Approved DALY Li-ion BMS units with Bluetooth & UART."
        : "Weatherproof packs built with 16-inch laptop sleeves.",
      ctaLabel: bms ? "View BMS stock" : "Explore daypacks",
      image: focus.cover?.src || "/catalog-3.webp",
      imageAlt: focus.cover?.alt || focus.name,
      href: focus.href,
      tone: "blue",
    });
  }

  cards.push({
    id: "featured-lighting",
    eyebrow: "Workspace Lighting",
    title: lamps ? "Task & Desk Lighting" : "Electrical & Lighting",
    subtitle: lamps
      ? "Brass and steel desk fixtures ready for immediate ship."
      : "Workshop task lamps, LED drivers, and bench light.",
    ctaLabel: "Explore lighting",
    image: lamps?.cover?.src || "/catalog-2.webp",
    imageAlt: lamps?.cover?.alt || "Aangan brass and steel desk lamp",
    href:
      lamps?.href ||
      findCategoryHref(
        categorySections,
        "electrical-supplies-lighting",
        "/categories/electrical-supplies-lighting/1302",
      ),
    tone: "slate",
  });

  cards.push({
    id: "featured-stationery",
    eyebrow: "Studio Stationery",
    title: notebooks ? "Archival Notebooks & Carry" : "Stationery & Drinkware",
    subtitle: notebooks
      ? "Thread-sewn linen notebooks and steel drinkware."
      : "Acid-free notebooks, pens, and insulated bottles.",
    ctaLabel: bottle ? "Shop stationery" : "Browse stationery",
    image: notebooks?.cover?.src || "/catalog-0.webp",
    imageAlt: notebooks?.cover?.alt || "Fieldwork hardcover linen notebook",
    href:
      notebooks?.href ||
      findCategoryHref(
        categorySections,
        "stationery-office-supplies",
        "/categories/stationery-office-supplies/1355",
      ),
    tone: "sand",
  });

  return cards.slice(0, 3);
}

/**
 * Deduplicates visible home categories in DB display order with concise labels.
 */
export function buildShopByCategoryTiles(
  categorySections: CategoryGroupInput[],
): ShopCategoryTileItem[] {
  const seen = new Set<string>();
  const tiles: ShopCategoryTileItem[] = [];

  for (const grp of categorySections) {
    for (const cat of grp.categories) {
      if (seen.has(cat.id)) continue;
      seen.add(cat.id);
      const slugFromHref = cat.href.split("/").filter(Boolean)[1] || "";
      tiles.push({
        id: cat.id,
        name: cat.name,
        displayName: formatConciseCategoryName(cat.name, cat.slug || slugFromHref),
        href: cat.href,
        icon: cat.icon || null,
      });
    }
  }

  return tiles;
}

/**
 * Builds truthful product rails strictly from Live catalog records.
 * Avoids empty rails and avoids duplicating the same items across adjacent rails.
 */
export function buildLiveProductRails(
  liveProducts: HomeLiveProductRecord[],
): HomeProductRailData[] {
  if (liveProducts.length === 0) return [];

  const lifestyleProducts = liveProducts.filter((p) => {
    const slug = p.category_slug || "";
    return (
      p.group_name === "Lifestyle" ||
      slug === "notebooks-diaries" ||
      slug === "drinkware" ||
      slug === "table-lamps" ||
      slug === "travel-bags"
    );
  });

  const technicalProducts = liveProducts.filter(
    (p) => !lifestyleProducts.some((lp) => lp.id === p.id),
  );

  const rails: HomeProductRailData[] = [];

  if (lifestyleProducts.length > 0) {
    rails.push({
      id: "rail-workspace",
      title: "Stationery, lighting & everyday carry",
      subtitle: `${lifestyleProducts.length} live catalog ${
        lifestyleProducts.length === 1 ? "listing" : "listings"
      }`,
      seeAllHref: "/categories/stationery-office-supplies/1355",
      products: lifestyleProducts,
    });
  }

  if (technicalProducts.length > 0) {
    rails.push({
      id: "rail-ev-electronics",
      title: "EV battery management & electronics",
      subtitle: `${technicalProducts.length} live catalog ${
        technicalProducts.length === 1 ? "listing" : "listings"
      }`,
      seeAllHref: "/categories/bms/1044",
      products: technicalProducts,
    });
  }

  if (rails.length === 0) {
    rails.push({
      id: "rail-catalog",
      title: "Featured catalog products",
      seeAllHref: "/search",
      products: liveProducts,
    });
  }

  return rails;
}

const BUDGET_PRESETS = [
  { id: "u499", label: "Under ₹499", maxRupees: 499 },
  { id: "u999", label: "Under ₹999", maxRupees: 999 },
  { id: "u1499", label: "Under ₹1,499", maxRupees: 1499 },
  { id: "u1999", label: "Under ₹1,999", maxRupees: 1999 },
  { id: "u4999", label: "Under ₹4,999", maxRupees: 4999 },
];

/**
 * Builds non-empty budget buckets strictly from live delivered prices in INR.
 */
export function buildBudgetBuckets(
  liveProducts: HomeLiveProductRecord[],
): BudgetBucketData[] {
  if (liveProducts.length === 0) return [];

  const buckets: BudgetBucketData[] = [];
  for (const preset of BUDGET_PRESETS) {
    const maxPaise = preset.maxRupees * 100;
    const matching = liveProducts.filter((p) => p.price_paise > 0 && p.price_paise <= maxPaise);
    if (matching.length === 0) continue;
    buckets.push({
      id: preset.id,
      label: preset.label,
      maxRupees: preset.maxRupees,
      maxPaise,
      seeAllHref: `/search?max_price=${preset.maxRupees}`,
      products: matching.slice(0, 12),
    });
  }

  return buckets.slice(0, 4);
}

export type { FooterCategory };
