import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  getCategoryPageData,
  getFooterCategories,
} from "../../../lib/catalog-read.mjs";
import { enrichCardsWithOfferMeta } from "../../../lib/home-catalog-read.mjs";
import { categoryCanonicalPath } from "../../../lib/category-slugs.mjs";
import { sanitizeRichHtml } from "../../../lib/sanitize.mjs";
import {
  breadcrumbJsonLd,
  buildCategoryTitle,
  publicPage,
} from "../../../lib/seo";
import { getSiteName } from "../../../lib/site-config.mjs";
import { Shell } from "../../cart/order-view";
import {
  FilterCatalogClient,
  type FacetPayload,
  type FilterState,
} from "../../components/filter-catalog-client";
import {
  getCachedNavDepartments,
  resolveDepartmentSlugForCategoryHref,
} from "../../lib/storefront-nav";
import { StorefrontFooter } from "../../storefront-footer";

export const dynamic = "force-dynamic";

function parseCategoryNumber(segments: string[]): number | null {
  if (segments.length === 2 && /^\d+$/.test(segments[1])) {
    return Number(segments[1]);
  }
  return null;
}

function parseUrlParams(sp: Record<string, string | string[] | undefined>) {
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
      : !["sort", "page", "brand", "origin", "min_price", "max_price", "budget", "in_stock", "colour", "capacity", "utm_source", "utm_medium", "utm_campaign"].includes(k)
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
  params,
  searchParams,
}: {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const num = parseCategoryNumber(slug);
  if (!num) return {};

  const data = await getCategoryPageData(num);
  if (data.status !== "ok" || !data.category) return {};

  const h1 = data.category.page_title_override || data.category.name;
  const pageTitle = buildCategoryTitle(h1, data.category.meta_title);
  const pageNum =
    typeof sp.page === "string" && /^[1-9]\d*$/.test(sp.page) && Number(sp.page) > 1
      ? Number(sp.page)
      : 1;

  const basePath = categoryCanonicalPath(
    data.category.slug,
    data.category.category_number,
  );
  const canonicalPath = pageNum > 1 ? `${basePath}?page=${pageNum}` : basePath;

  const parsed = parseUrlParams(sp);
  const hasFilterOrSort =
    parsed.brands.length > 0 ||
    parsed.origins.length > 0 ||
    parsed.priceMin !== null ||
    parsed.priceMax !== null ||
    parsed.inStockOnly ||
    Object.keys(parsed.dynamicSpecs).length > 0 ||
    parsed.sort !== "relevance";

  const isEmpty = (data.totalCategoryProducts || 0) === 0;
  const description =
    data.category.meta_description ||
    data.category.short_description ||
    `Compare prices for ${h1} from sellers and manufacturers across India on ${getSiteName()}.`;

  return publicPage(pageTitle, canonicalPath, description, {
    rawTitle: true,
    noindex: isEmpty || hasFilterOrSort,
  });
}

export default async function CategoryDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const num = parseCategoryNumber(slug);
  if (!num) notFound();

  const parsed = parseUrlParams(sp);

  const [data, footerCats] = await Promise.all([
    getCategoryPageData(num, {
      page: parsed.page,
      pageSize: 24,
      sort: parsed.sort,
      brands: parsed.brands,
      origins: parsed.origins,
      priceMin: parsed.priceMin,
      priceMax: parsed.priceMax,
      inStockOnly: parsed.inStockOnly,
      dynamicSpecs: parsed.dynamicSpecs,
    }),
    getFooterCategories(),
  ]);

  if (data.status === "not_found") notFound();
  if (data.status === "redirect") redirect(data.target || "/");
  if (!data.category) notFound();

  const category = data.category;
  const breadcrumbs = data.breadcrumbs || [];
  const children = data.children || [];
  const siblings = data.siblings || [];
  const relatedCategories = data.relatedCategories || [];
  const products = data.products || [];
  const totalCount = data.totalCount || 0;
  const totalCategoryProducts = data.totalCategoryProducts || 0;

  const canonical = category.href;
  const h1Text = category.page_title_override || category.name;
  const cleanIntro = sanitizeRichHtml(category.intro_text || "");
  const jsonBreadcrumbs = [{ name: "Home", href: "/" }, ...breadcrumbs];

  const initialState: FilterState = {
    q: "",
    category: String(category.category_number),
    brand: parsed.brands,
    origin: parsed.origins,
    minPrice: parsed.minPriceStr,
    maxPrice: parsed.maxPriceStr,
    inStock: parsed.inStockOnly,
    specs: parsed.clientSpecs,
    sort: parsed.sort,
    page: parsed.page,
  };

  const activeDepartmentSlug = resolveDepartmentSlugForCategoryHref(
    await getCachedNavDepartments(),
    breadcrumbs[0]?.href,
  );

  return (
    <Shell
      activeDepartmentSlug={activeDepartmentSlug}
      footer={<StorefrontFooter categories={footerCats} />}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: breadcrumbJsonLd(jsonBreadcrumbs),
        }}
      />

      <nav className="crumb" aria-label="Breadcrumb">
        <Link href="/">Home</Link>
        {breadcrumbs.map((b: { name: string; href: string }, idx: number) => (
          <span key={b.href}>
            {" / "}
            {idx === breadcrumbs.length - 1 ? (
              <span aria-current="page">{b.name}</span>
            ) : (
              <Link href={b.href}>{b.name}</Link>
            )}
          </span>
        ))}
      </nav>

      <h1 style={{ marginBottom: 8 }}>{h1Text}</h1>
      {category.short_description ? (
        <p className="cat-lead-desc">{category.short_description}</p>
      ) : null}

      {children.length > 0 ? (
        <nav className="chips" aria-label="Subcategories">
          {children.map((ch: { id: string; name: string; href: string }) => (
            <Link key={ch.id} href={ch.href}>
              {ch.name}
            </Link>
          ))}
        </nav>
      ) : null}

      {cleanIntro ? (
        <div
          className="cat-intro-html"
          dangerouslySetInnerHTML={{ __html: cleanIntro }}
        />
      ) : null}

      {totalCategoryProducts === 0 ? (
        <div className="parcel empty-state" style={{ marginTop: 14 }}>
          <h2 style={{ marginTop: 0 }}>Products coming soon</h2>
          <p>
            No published products are currently available in {category.name}.
            Explore related or sibling categories below:
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
            {siblings.map((sb: { id: string; name: string; href: string }) => (
              <Link
                key={sb.id}
                href={sb.href}
                className="secondary"
                style={{ textDecoration: "none" }}
              >
                {sb.name}
              </Link>
            ))}
            {relatedCategories.map((rl: { id: string; name: string; href: string }) => (
              <Link
                key={rl.id}
                href={rl.href}
                className="secondary"
                style={{ textDecoration: "none" }}
              >
                {rl.name}
              </Link>
            ))}
            <Link href="/categories" className="secondary" style={{ textDecoration: "none" }}>
              Browse all categories
            </Link>
          </div>
        </div>
      ) : (
        <FilterCatalogClient
          mode="category"
          basePath={canonical}
          fixedCategoryNumber={category.category_number}
          initialProducts={await enrichCardsWithOfferMeta(products)}
          initialTotal={totalCount}
          initialFacets={data.facets as FacetPayload}
          initialState={initialState}
        />
      )}

      {relatedCategories.length > 0 && totalCategoryProducts > 0 ? (
        <section style={{ marginTop: 32 }}>
          <h2 style={{ fontSize: 18 }}>Related Categories</h2>
          <nav className="chips" aria-label="Related categories">
            {relatedCategories.map((rl: { id: string; name: string; href: string }) => (
              <Link key={rl.id} href={rl.href}>
                {rl.name}
              </Link>
            ))}
          </nav>
        </section>
      ) : null}
    </Shell>
  );
}
