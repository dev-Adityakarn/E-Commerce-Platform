import Link from "next/link";
import {
  getFooterCategories,
  searchStorefrontProducts,
} from "../../lib/catalog-read.mjs";
import { enrichCardsWithOfferMeta } from "../../lib/home-catalog-read.mjs";
import { publicPage } from "../../lib/seo";
import { Shell } from "../cart/order-view";
import {
  FilterCatalogClient,
  type FacetPayload,
  type FilterState,
} from "../components/filter-catalog-client";
import { StorefrontFooter } from "../storefront-footer";

export const dynamic = "force-dynamic";

function parseSearchPageParams(sp: Record<string, string | string[] | undefined>) {
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const categoryNum =
    typeof sp.category === "string" && /^\d+$/.test(sp.category) ? Number(sp.category) : null;
  const brands = typeof sp.brand === "string" ? sp.brand.split(",").filter(Boolean) : [];
  const origins = typeof sp.origin === "string" ? sp.origin.split(",").filter(Boolean) : [];
  const minPriceStr = typeof sp.min_price === "string" ? sp.min_price : "";
  const maxPriceStr =
    typeof sp.max_price === "string"
      ? sp.max_price
      : typeof sp.budget === "string"
        ? sp.budget
        : "";
  const priceMin = /^\d+$/.test(minPriceStr) ? Number(minPriceStr) : null;
  const priceMax = /^\d+$/.test(maxPriceStr) ? Number(maxPriceStr) : null;
  const inStockOnly = sp.in_stock === "1" || sp.in_stock === "true";
  const sort = typeof sp.sort === "string" ? sp.sort : "relevance";
  const page =
    typeof sp.page === "string" && /^[1-9]\d*$/.test(sp.page) ? Number(sp.page) : 1;

  const dynamicSpecs: Record<
    string,
    { kind: "set"; values: string[] } | { kind: "range"; min: number | null; max: number | null } | { kind: "bool" }
  > = {};
  const clientSpecs: Record<string, string | string[]> = {};

  for (const [k, raw] of Object.entries(sp)) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    const val = raw.trim();
    const specKey = k.startsWith("f_")
      ? k.slice(2)
      : !["q", "category", "sort", "page", "brand", "origin", "min_price", "max_price", "budget", "in_stock", "colour", "capacity"].includes(k)
        ? k
        : "";
    if (!specKey) continue;

    if (val === "true" || val === "yes") {
      dynamicSpecs[specKey] = { kind: "bool" };
      clientSpecs[specKey] = "true";
    } else if (/^\d+(?:\.\d+)?-\d+(?:\.\d+)?$/.test(val)) {
      const [lo, hi] = val.split("-").map(Number);
      dynamicSpecs[specKey] = { kind: "range", min: lo, max: hi };
      clientSpecs[specKey] = val;
    } else {
      const arr = val.split(",").map((s) => s.trim()).filter(Boolean);
      dynamicSpecs[specKey] = { kind: "set", values: arr };
      clientSpecs[specKey] = val.includes(",") ? arr : val;
    }
  }

  return {
    q,
    categoryNum,
    brands,
    origins,
    priceMin,
    priceMax,
    minPriceStr,
    maxPriceStr,
    inStockOnly,
    dynamicSpecs,
    clientSpecs,
    sort,
    page,
  };
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const label = q ? `Search: ${q}` : "Search products";
  return publicPage(label, "/search", "Search catalog products and compare delivered prices.", {
    noindex: true,
  });
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const parsed = parseSearchPageParams(sp);

  const [results, footerCats] = await Promise.all([
    searchStorefrontProducts({
      q: parsed.q,
      categoryNumber: parsed.categoryNum,
      brands: parsed.brands,
      origins: parsed.origins,
      priceMin: parsed.priceMin,
      priceMax: parsed.priceMax,
      inStockOnly: parsed.inStockOnly,
      dynamicSpecs: parsed.dynamicSpecs,
      sort: parsed.sort,
      page: parsed.page,
      pageSize: 24,
    }),
    getFooterCategories(),
  ]);

  const initialState: FilterState = {
    q: parsed.q,
    category: parsed.categoryNum ? String(parsed.categoryNum) : "",
    brand: parsed.brands,
    origin: parsed.origins,
    minPrice: parsed.minPriceStr,
    maxPrice: parsed.maxPriceStr,
    inStock: parsed.inStockOnly,
    specs: parsed.clientSpecs,
    sort: parsed.sort,
    page: parsed.page,
  };

  const [hydratedProducts, hydratedRelaxed] = await Promise.all([
    enrichCardsWithOfferMeta(results.products || []),
    enrichCardsWithOfferMeta(results.relaxedProducts || []),
  ]);

  return (
    <Shell query={parsed.q} footer={<StorefrontFooter categories={footerCats} />}>
      <div className="crumb">
        <Link href="/">Home</Link> / <span>Search</span>
      </div>

      <h1 style={{ marginBottom: 14 }}>
        {parsed.q ? `Results for “${parsed.q}”` : "All Live Products"}
      </h1>

      <FilterCatalogClient
        mode="search"
        basePath="/search"
        initialProducts={hydratedProducts}
        initialTotal={results.totalCount}
        initialFacets={results.facets as FacetPayload}
        initialState={initialState}
        initialSearchMeta={{
          matchedCategory: results.parsedQuery?.matchedCategory || null,
          suggestedChips: results.parsedQuery?.suggestedChips || [],
          didYouMean: results.didYouMean || null,
          relaxedProducts: hydratedRelaxed,
          popularCategories: results.popularCategories || [],
          searchEventId: results.searchEventId || null,
          correctionsApplied: results.parsedQuery?.correctionsApplied || [],
        }}
      />
    </Shell>
  );
}
