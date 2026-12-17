import { preconnect, prefetchDNS } from "react-dom";
import { redirect } from "next/navigation";
import {
  getHomeLiveBrands,
  getHomeLiveCatalogProducts,
} from "../lib/home-catalog-read.mjs";
import { publicPage } from "../lib/seo";
import { getImageBaseUrl, getSiteName } from "../lib/site-config.mjs";
import { Shell } from "./cart/order-view";
import { HomeBrandShelf } from "./components/home-brand-shelf";
import { HomeBudgetBrowse } from "./components/home-budget-browse";
import { HomeFeaturedCollections } from "./components/home-featured-collections";
import { HomeMainCarousel } from "./components/home-main-carousel";
import { HomeProductRails } from "./components/home-product-rails";
import { HomeSeoSection } from "./components/home-seo-section";
import { HomeShopByCategory } from "./components/home-shop-by-category";
import { HomeTrustStrip } from "./components/home-trust-strip";
import {
  buildBudgetBuckets,
  buildFeaturedCollections,
  buildLiveProductRails,
  buildShopByCategoryTiles,
  type HomeLiveProductRecord,
} from "./lib/home-merchandising";
import {
  getCachedFooterCategories,
  getCachedHomeMerchandisingData,
  getCachedHomeSections,
} from "./lib/storefront-nav";
import { StorefrontFooter } from "./storefront-footer";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, unknown>>;
}) {
  const params = await searchParams;
  const siteName = getSiteName();
  const meta = publicPage(
    `Shop the collection | ${siteName}`,
    "/",
    "Compare products, manufacturers, and delivered prices across India.",
    { rawTitle: true },
  );
  if (Object.keys(params).some((key) => !key.startsWith("utm_") && key !== "ref")) {
    meta.robots = { index: false, follow: true };
  }
  return meta;
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filterKeys = ["q", "colour", "budget", "capacity", "category"];
  const hasSearchOrFilter = filterKeys.some((k) => {
    const v = params[k];
    return typeof v === "string" && v.trim() !== "";
  });
  if (hasSearchOrFilter) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (typeof v === "string" && v.trim() !== "") qs.set(k, v);
    }
    redirect(`/search?${qs.toString()}`);
  }

  const [
    sections,
    footerCats,
    merchandising,
    liveProductsRaw,
    liveBrands,
  ] = await Promise.all([
    getCachedHomeSections(),
    getCachedFooterCategories(),
    getCachedHomeMerchandisingData(),
    getHomeLiveCatalogProducts(),
    getHomeLiveBrands(),
  ]);
  const siteName = getSiteName();
  const imageBaseUrl = getImageBaseUrl();
  if (imageBaseUrl) {
    prefetchDNS(imageBaseUrl);
    preconnect(imageBaseUrl);
  }

  const liveProducts = liveProductsRaw as HomeLiveProductRecord[];
  const featuredCards = buildFeaturedCollections(liveProducts, sections);
  const categoryTiles = buildShopByCategoryTiles(sections);
  const productRails = buildLiveProductRails(liveProducts);
  const budgetBuckets = buildBudgetBuckets(liveProducts);

  return (
    <Shell home footer={<StorefrontFooter categories={footerCats} />}>
      <h1 className="sr-only">
        {siteName}: buy from manufacturers, wholesalers and shops
      </h1>

      <HomeMainCarousel slides={merchandising.carouselSlides as never[]} />

      <HomeFeaturedCollections cards={featuredCards} />

      <HomeShopByCategory tiles={categoryTiles} />

      <HomeProductRails rails={productRails} />

      <HomeBudgetBrowse buckets={budgetBuckets} />

      <HomeBrandShelf brands={liveBrands} />

      <HomeTrustStrip />

      <HomeSeoSection
        siteName={siteName}
        popularCategories={footerCats}
      />
    </Shell>
  );
}
