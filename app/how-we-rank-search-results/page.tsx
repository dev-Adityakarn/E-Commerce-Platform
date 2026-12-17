import Link from "next/link";
import { getFooterCategories } from "../../lib/catalog-read.mjs";
import { SEARCH_RANKING_CONFIG } from "../../lib/search-ranking-config.mjs";
import { publicPage } from "../../lib/seo";
import { getSiteName } from "../../lib/site-config.mjs";
import { Shell } from "../cart/order-view";
import { StorefrontFooter } from "../storefront-footer";

export async function generateMetadata() {
  return publicPage(
    `How we rank search results | ${getSiteName()}`,
    "/how-we-rank-search-results",
    "Plain-language explanation of the factors and weights that determine search ranking order.",
    { rawTitle: true },
  );
}

export default async function HowWeRankPage() {
  const footerCats = await getFooterCategories();
  const siteName = getSiteName();

  return (
    <Shell footer={<StorefrontFooter categories={footerCats} />}>
      <nav className="crumb" aria-label="Breadcrumb">
        <Link href="/">Home</Link> / <Link href="/search">Search</Link> /{" "}
        <span aria-current="page">How we rank search results</span>
      </nav>

      <article style={{ maxWidth: 820 }}>
        <h1>How we rank search results</h1>
        <p style={{ fontSize: 16, lineHeight: 1.6, color: "var(--ink-slate)" }}>
          On {siteName}, search results are ordered purely by relevance, stock readiness, listing
          completeness, and aggregate product interest. Sellers and brands cannot pay for a higher
          search position.
        </p>

        <div
          className="parcel"
          style={{ marginTop: 18, marginBottom: 24, background: "var(--surface-card-soft)" }}
        >
          <strong>Zero paid search placement</strong>
          <p style={{ margin: "6px 0 0", fontSize: 14 }}>
            Policy version <code>{SEARCH_RANKING_CONFIG.version}</code> · Paid listings are{" "}
            {SEARCH_RANKING_CONFIG.paidPlacementAllowed
              ? 'permitted and labelled "Sponsored"'
              : "currently disabled; if ever introduced in future, they will be explicitly labelled \"Sponsored\"."}
          </p>
        </div>

        <h2>Ranking factors in order of importance</h2>
        <div style={{ display: "grid", gap: 14, marginTop: 14 }}>
          {SEARCH_RANKING_CONFIG.factors.map((factor) => (
            <section
              key={factor.id}
              className="parcel"
              style={{ display: "grid", gap: 8 }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <h3 style={{ margin: 0, fontSize: 17 }}>
                  {factor.order}. {factor.title}
                </h3>
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: "var(--brand-primary)",
                    background: "var(--surface-soft-blue)",
                    padding: "4px 10px",
                    borderRadius: 999,
                  }}
                >
                  Relative weight: {factor.weightPercent}%
                </span>
              </div>
              <div
                style={{
                  height: 7,
                  borderRadius: 999,
                  background: "var(--border-subtle)",
                  overflow: "hidden",
                }}
                aria-hidden="true"
              >
                <div
                  style={{
                    width: `${factor.weightPercent}%`,
                    height: "100%",
                    background: "var(--brand-primary)",
                  }}
                />
              </div>
              <p style={{ margin: 0, lineHeight: 1.55, color: "var(--ink-slate)", fontSize: 14 }}>
                {factor.plainExplanation}
              </p>
            </section>
          ))}
        </div>
      </article>
    </Shell>
  );
}
