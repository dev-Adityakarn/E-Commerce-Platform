import Link from "next/link";
import { preconnect, prefetchDNS } from "react-dom";
import { redirect } from "next/navigation";
import {
  getFooterCategories,
  getHomeCategorySections,
  getHomeMerchandisingData,
} from "../lib/catalog-read.mjs";
import { publicPage } from "../lib/seo";
import { getImageBaseUrl, getSiteName } from "../lib/site-config.mjs";
import { CategoryIconBadge } from "./admin/components/category-icon";
import { Shell } from "./cart/order-view";
import { HomeCategoryStrip } from "./components/home-category-strip";
import { HomeMainCarousel } from "./components/home-main-carousel";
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

  const [sections, footerCats, merchandising] = await Promise.all([
    getHomeCategorySections(),
    getFooterCategories(),
    getHomeMerchandisingData(),
  ]);
  const imageBaseUrl = getImageBaseUrl();
  if (imageBaseUrl) {
    prefetchDNS(imageBaseUrl);
    preconnect(imageBaseUrl);
  }

  return (
    <Shell home footer={<StorefrontFooter categories={footerCats} />}>
      <HomeCategoryStrip items={merchandising.stripItems} />

      <HomeMainCarousel slides={merchandising.carouselSlides as never[]} />

      <section className="home-cats" aria-labelledby="home-cats-heading">
        <div className="home-cats-header">
          <h2 id="home-cats-heading" className="browse-title">
            Product Categories
          </h2>
          <Link href="/categories" className="home-cats-viewall-top">
            View all categories →
          </Link>
        </div>

        {sections.map((group) => (
          <div key={group.id} className="home-cat-group">
            <h3 className="home-group-heading">{group.name}</h3>
            <div className="home-cat-grid">
              {group.categories.map((cat: {
                id: string;
                name: string;
                icon: string | null;
                href: string;
                subcategories: { id: string; name: string; href: string }[];
              }) => (
                <article key={cat.id} className="home-cat-card">
                  <Link href={cat.href} className="home-cat-tile-link">
                    <span className="home-cat-icon" aria-hidden="true">
                      <CategoryIconBadge
                        icon={cat.icon}
                        alt=""
                        size={26}
                        imageBaseUrl={imageBaseUrl}
                      />
                    </span>
                    <span className="home-cat-name">{cat.name}</span>
                  </Link>

                  <ul className="home-cat-sublist">
                    {cat.subcategories.map((sub) => (
                      <li key={sub.id}>
                        <Link href={sub.href}>{sub.name}</Link>
                      </li>
                    ))}
                  </ul>

                  <Link href={cat.href} className="home-cat-viewall">
                    View all
                  </Link>
                </article>
              ))}
            </div>
          </div>
        ))}

        <div className="home-cats-footer">
          <Link href="/categories" className="btn-secondary-link">
            View all categories
          </Link>
        </div>
      </section>
    </Shell>
  );
}
