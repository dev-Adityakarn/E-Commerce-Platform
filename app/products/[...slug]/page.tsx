import Link from "next/link";
import { preconnect, prefetchDNS, preload } from "react-dom";
import { notFound, redirect } from "next/navigation";
import {
  FileText,
  PackageCheck,
  RotateCcw,
  ShieldCheck,
  Store,
  Truck,
} from "lucide-react";
import { getNotebook } from "../../../lib/catalog";
import {
  getFooterCategories,
  getProductByCode,
} from "../../../lib/catalog-read.mjs";
import {
  isValidProductCode,
  productCanonicalPath,
} from "../../../lib/category-slugs.mjs";
import { getImageBaseUrl } from "../../../lib/site-config.mjs";
import { money } from "../../../lib/en";
import { sanitizeRichHtml } from "../../../lib/sanitize.mjs";
import {
  breadcrumbJsonLd,
  buildProductTitle,
  offerData,
  productJson,
  publicPage,
  siteUrl,
} from "../../../lib/seo";
import { Shell } from "../../cart/order-view";
import { AddToCartForm } from "../../components/add-to-cart-button";
import { ProductCard } from "../../components/product-card";
import { Rail } from "../../components/ui/rail";
import { SectionHeader } from "../../components/ui/section-header";
import {
  getCachedHomeStripItems,
  getCachedNavDepartments,
  resolveDepartmentSlugForCategoryHref,
} from "../../lib/storefront-nav";
import { StorefrontFooter } from "../../storefront-footer";
import ProductView from "../field-notes/view";
import { ProductGallery } from "./product-gallery";
import { ProductPurchaseClient } from "./product-purchase-client";

export const dynamic = "force-dynamic";

function extractCode(segments: string[]): string | null {
  if (segments.length === 2 && isValidProductCode(segments[1])) {
    return segments[1];
  }
  return null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const code = extractCode(slug);
  if (!code) return {};

  const data = await getProductByCode(code);
  if (data.status !== "ok") return {};

  const p = data.product;
  const canonicalPath = productCanonicalPath(p.slug, p.code);
  const title = buildProductTitle(p.name, p.meta_title);
  const fallbackDesc =
    Array.isArray(p.key_features) && p.key_features.length > 0
      ? p.key_features.slice(0, 3).join(". ")
      : p.description;
  return publicPage(title, canonicalPath, p.meta_description || fallbackDesc, {
    rawTitle: true,
  });
}

export default async function ProductDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<{ variant?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const code = extractCode(slug);
  if (!code) notFound();

  const [data, footerCats, departments, stripItems] = await Promise.all([
    getProductByCode(code),
    getFooterCategories(),
    getCachedNavDepartments(),
    getCachedHomeStripItems(),
  ]);
  if (data.status === "not_found") notFound();
  if (data.status === "redirect") redirect(data.target || "/");
  if (!("product" in data) || !data.product) notFound();

  const product = data.product;
  const breadcrumbs = data.breadcrumbs || [];
  const activeDepartmentSlug = resolveDepartmentSlugForCategoryHref(
    departments,
    breadcrumbs[0]?.href,
  );
  const photos = (data.photos || []).filter((m): m is NonNullable<typeof m> => Boolean(m));
  const offers = data.offers || [];
  const relatedProducts = data.relatedProducts || data.similarProducts || [];
  const variant = sp.variant;

  // Preserve interactive showcase for legacy seed field-notes
  if (product.id === "field-notes") {
    const nb = await getNotebook();
    if (nb) {
      if (variant && !nb.listings.some((o) => o.variant === variant)) notFound();
      const crumbJson = breadcrumbJsonLd([
        { name: "Home", href: "/" },
        ...breadcrumbs,
        { name: product.name, href: product.href },
      ]);
      return (
        <>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: crumbJson }}
          />
          <ProductView
            origin={siteUrl(product.href)}
            initialVariant={variant}
            breadcrumbs={breadcrumbs}
            stripItems={stripItems}
            departments={departments}
            activeDepartmentSlug={activeDepartmentSlug}
            {...nb}
          />
          <StorefrontFooter categories={footerCats} />
        </>
      );
    }
  }

  const visibleOffers = variant
    ? offers.filter((o: { variant: string }) => o.variant === variant)
    : offers;
  const displayOffers = visibleOffers.length ? visibleOffers : offers;
  const cleanHtml = sanitizeRichHtml(product.description_html || "");
  const keyFeatures: string[] = Array.isArray(product.key_features)
    ? product.key_features.filter(Boolean)
    : [];
  const keySpecs: { name: string; value: string }[] = product.keySpecs || [];
  const groupedSpecs: Record<string, { name: string; value: string }[]> =
    product.groupedSpecs || { General: [], Electrical: [], Physical: [], Certifications: [] };
  const hasAnySpecs =
    Boolean(product.sku || product.mpn || product.gtin) ||
    Object.values(groupedSpecs).some((arr) => arr.length > 0);

  const lowestPrice =
    displayOffers.length > 0
      ? Math.min(
          ...displayOffers.map(
            (o: { price_paise: number; shipping_paise: number }) =>
              o.price_paise + o.shipping_paise,
          ),
        )
      : Number(product.price_paise || 0);

  const jsonBreadcrumbs = [
    { name: "Home", href: "/" },
    ...breadcrumbs,
    { name: product.name, href: product.href },
  ];

  const jsonOffers = displayOffers.map(
    (o: {
      seller: string;
      price_paise: number;
      shipping_paise: number;
      units: number;
    }) =>
      offerData(o.seller, o.price_paise + o.shipping_paise, o.units, {
        url: product.href,
        shippingPaise: o.shipping_paise,
        hasReturnPolicy: Boolean(product.return_policy),
      }),
  );

  const realPhotosForJson = photos
    .filter((p) => !p.is_placeholder && (p.url800 || p.url1600))
    .map((p) => p.url1600 || p.url800);

  const imgOrigin = getImageBaseUrl();
  if (imgOrigin) {
    prefetchDNS(imgOrigin);
    preconnect(imgOrigin);
  }
  const primaryPhoto = photos[0];
  if (primaryPhoto && !primaryPhoto.is_placeholder) {
    const src400 = primaryPhoto.url400;
    const src800 = primaryPhoto.url800;
    const src1600 = primaryPhoto.url1600;
    preload(src800 || src400, {
      as: "image",
      imageSrcSet: src400 ? `${src400} 400w, ${src800} 800w, ${src1600} 1600w` : undefined,
      imageSizes: "(max-width: 760px) 100vw, 46vw",
      fetchPriority: "high",
    });
  }

  const jumpLinks = [
    { id: "pdp-description", label: "Description", show: Boolean(cleanHtml || product.description) },
    { id: "pdp-specs", label: "Specifications", show: hasAnySpecs },
    { id: "pdp-box", label: "In the box", show: Boolean(product.in_the_box) },
    { id: "pdp-datasheet", label: "Datasheet", show: Boolean(product.datasheet_url) },
    { id: "pdp-legal", label: "Seller and legal information", show: true },
  ].filter((x) => x.show);

  return (
    <Shell
      activeDepartmentSlug={activeDepartmentSlug}
      footer={<StorefrontFooter categories={footerCats} />}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: breadcrumbJsonLd(jsonBreadcrumbs) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: productJson({
            name: product.name,
            description: product.meta_description || product.description,
            path: product.href,
            brand: product.brand || null,
            mpn: product.mpn || product.sku || null,
            gtin: product.gtin || null,
            sku: product.sku || null,
            images: realPhotosForJson,
            offers: jsonOffers,
          }),
        }}
      />

      <nav className="crumb" aria-label="Breadcrumb">
        <Link href="/">Home</Link>
        {breadcrumbs.map((b: { name: string; href: string }) => (
          <span key={b.href}>
            {" / "}
            <Link href={b.href}>{b.name}</Link>
          </span>
        ))}
        <span>
          {" / "}
          <span aria-current="page">{product.name}</span>
        </span>
      </nav>

      {/* Main Buyer-First Product Fold */}
      <div className="pdp-grid">
        <div className="pdp-left">
          <ProductGallery photos={photos} fallbackTitle={product.name} />
        </div>

        <div className="pdp-right">
          {product.brand ? (
            <Link
              href={`/search?q=${encodeURIComponent(product.brand)}`}
              className="pdp-brand-link"
            >
              {product.brand}
            </Link>
          ) : null}

          <h1 className="pdp-h1">{product.name}</h1>

          {keySpecs.length > 0 ? (
            <div className="pdp-key-specs" aria-label="Key specifications">
              {keySpecs.map((ks) => (
                <span key={ks.name} className="pdp-key-chip">
                  <strong>{ks.name}:</strong> {ks.value}
                </span>
              ))}
            </div>
          ) : null}

          {lowestPrice > 0 ? (
            <div className="pdp-price-block">
              <div className="pdp-price-main">
                <strong className="headline-price">{money(lowestPrice)}</strong>
                {product.discount_percent > 0 && product.prior_price_paise ? (
                  <span className="pdp-discount-badge">
                    -{product.discount_percent}% from prior lowest {money(product.prior_price_paise)}
                  </span>
                ) : null}
              </div>
              {product.mrp_paise && product.mrp_paise > 0 ? (
                <div className="pdp-mrp-line">
                  MRP {money(product.mrp_paise)} (inclusive of all taxes)
                </div>
              ) : (
                <div className="pdp-mrp-line">Delivered price (inclusive of all taxes)</div>
              )}
            </div>
          ) : null}

          <div className={`pdp-stock-badge ${product.in_stock ? "is-in" : "is-out"}`} role="status">
            {product.in_stock
              ? `In stock${product.available_stock ? ` (${product.available_stock} units available)` : ""}`
              : "Out of stock"}
          </div>

          <ProductPurchaseClient
            productId={product.id}
            moq={Number(product.moq || 1)}
            offers={displayOffers}
          />

          {keyFeatures.length > 0 ? (
            <section className="pdp-features-box">
              <h2>About this item</h2>
              <ul>
                {keyFeatures.map((feat, idx) => (
                  <li key={idx}>{feat}</li>
                ))}
              </ul>
            </section>
          ) : null}

          <div className="pdp-trust-grid">
            {product.seller_business_name || product.seller_name ? (
              <div className="pdp-trust-row">
                <Store size={17} aria-hidden="true" />
                <div>
                  <strong>Sold by {product.seller_business_name || product.seller_name}</strong>
                  {product.seller_phone || product.seller_email ? (
                    <span>
                      Customer care: {[product.seller_phone, product.seller_email].filter(Boolean).join(" · ")}
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}

            {product.delivery_info || (displayOffers[0]?.eta_min && displayOffers[0]?.eta_max) ? (
              <div className="pdp-trust-row">
                <Truck size={17} aria-hidden="true" />
                <div>
                  <strong>Delivery</strong>
                  <span>
                    {product.delivery_info ||
                      `Estimated dispatch in ${displayOffers[0].eta_min}–${displayOffers[0].eta_max} business days`}
                  </span>
                </div>
              </div>
            ) : null}

            {product.return_policy ? (
              <div className="pdp-trust-row">
                <RotateCcw size={17} aria-hidden="true" />
                <div>
                  <strong>Returns, refunds &amp; exchange</strong>
                  <span>{product.return_policy}</span>
                </div>
              </div>
            ) : null}

            {product.warranty_period ? (
              <div className="pdp-trust-row">
                <ShieldCheck size={17} aria-hidden="true" />
                <div>
                  <strong>Warranty</strong>
                  <span>
                    {product.warranty_period}
                    {product.warranty_terms ? ` — ${product.warranty_terms}` : ""}
                  </span>
                </div>
              </div>
            ) : null}

            {product.country_of_origin || product.certifications ? (
              <div className="pdp-trust-row">
                <PackageCheck size={17} aria-hidden="true" />
                <div>
                  {product.country_of_origin ? (
                    <span>
                      <strong>Country of origin:</strong> {product.country_of_origin}
                    </span>
                  ) : null}
                  {product.certifications ? (
                    <span>
                      <strong>Certifications:</strong> {product.certifications}
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Section Jump Bar */}
      {jumpLinks.length > 0 ? (
        <nav className="pdp-jump-nav" aria-label="Product sections">
          {jumpLinks.map((jl) => (
            <a key={jl.id} href={`#${jl.id}`}>
              {jl.label}
            </a>
          ))}
        </nav>
      ) : null}

      {/* Detailed Sections */}
      <div className="pdp-sections">
        {cleanHtml || product.description ? (
          <details id="pdp-description" className="pdp-acc" open>
            <summary>Description</summary>
            <div className="pdp-acc-body">
              {cleanHtml ? (
                <div
                  className="desc prod-rich-desc"
                  dangerouslySetInnerHTML={{ __html: cleanHtml }}
                />
              ) : (
                <p className="desc">{product.description}</p>
              )}
            </div>
          </details>
        ) : null}

        {hasAnySpecs ? (
          <details id="pdp-specs" className="pdp-acc" open>
            <summary>Specifications</summary>
            <div className="pdp-acc-body">
              <div className="pdp-spec-groups">
                {(["General", "Electrical", "Physical", "Certifications"] as const).map((groupName) => {
                  const rows = groupedSpecs[groupName] || [];
                  const extraIds =
                    groupName === "General"
                      ? [
                          product.mpn ? { name: "Model Number (MPN)", value: product.mpn } : null,
                          product.sku ? { name: "SKU", value: product.sku } : null,
                          product.gtin ? { name: "GTIN / Barcode", value: product.gtin } : null,
                        ].filter((x): x is { name: string; value: string } => Boolean(x))
                      : [];
                  const combined = [...extraIds, ...rows];
                  if (!combined.length) return null;
                  return (
                    <div key={groupName} className="pdp-spec-table-wrap">
                      <h3>{groupName}</h3>
                      <table className="pdp-spec-table">
                        <tbody>
                          {combined.map((item) => (
                            <tr key={item.name}>
                              <th>{item.name}</th>
                              <td>{item.value}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })}
              </div>
            </div>
          </details>
        ) : null}

        {product.in_the_box ? (
          <details id="pdp-box" className="pdp-acc" open>
            <summary>What&apos;s in the box</summary>
            <div className="pdp-acc-body">
              <p>{product.in_the_box}</p>
            </div>
          </details>
        ) : null}

        {product.datasheet_url ? (
          <details id="pdp-datasheet" className="pdp-acc" open>
            <summary>Technical Datasheet</summary>
            <div className="pdp-acc-body">
              <a
                href={product.datasheet_url}
                target="_blank"
                rel="noopener noreferrer"
                className="secondary"
                style={{ display: "inline-flex", alignItems: "center", gap: 8, textDecoration: "none" }}
              >
                <FileText size={16} aria-hidden="true" />
                <span>Download {product.datasheet_name || "Datasheet PDF"}</span>
              </a>
            </div>
          </details>
        ) : null}

        {displayOffers.length > 1 ? (
          <section className="pdp-offers-sec">
            <h2>Compare seller offers</h2>
            <div className="pdp-offers-grid">
              {displayOffers.map(
                (o: {
                  id: string;
                  seller: string;
                  kind: string;
                  colour: string;
                  capacity_ml: number | null;
                  price_paise: number;
                  shipping_paise: number;
                  units: number;
                  eta_min: number;
                  eta_max: number;
                }) => (
                  <article className="parcel" key={o.id}>
                    <p className="eyebrow">
                      {o.kind === "first_party" ? "Storefront direct" : "Marketplace seller"} ·{" "}
                      {o.colour}
                      {o.capacity_ml ? ` · ${o.capacity_ml} ml` : ""}
                    </p>
                    <h3>{o.seller}</h3>
                    <b>{money(o.price_paise + o.shipping_paise)} delivered</b>
                    <p>
                      {o.units > 0
                        ? `${o.units} in stock · ${o.eta_min}–${o.eta_max} business days`
                        : "Out of stock"}
                    </p>
                    <AddToCartForm
                      offerId={o.id}
                      disabled={!o.units}
                      ariaLabel={`Add to cart from ${o.seller}`}
                    />
                  </article>
                ),
              )}
            </div>
          </section>
        ) : null}

        {/* India E-Commerce Rules (2026) Legal Disclosures */}
        <details id="pdp-legal" className="pdp-acc" open>
          <summary>Seller &amp; Legal Information</summary>
          <div className="pdp-acc-body">
            <table className="pdp-spec-table">
              <tbody>
                {product.generic_name ? (
                  <tr><th>Generic Name</th><td>{product.generic_name}</td></tr>
                ) : null}
                {product.net_quantity ? (
                  <tr><th>Net Quantity</th><td>{product.net_quantity}</td></tr>
                ) : null}
                {product.country_of_origin ? (
                  <tr><th>Country of Origin</th><td>{product.country_of_origin}</td></tr>
                ) : null}
                {product.mrp_paise ? (
                  <tr><th>MRP</th><td>{money(product.mrp_paise)} (inclusive of all taxes)</td></tr>
                ) : null}
                {product.manufacturer_name || product.manufacturer_address ? (
                  <tr>
                    <th>Manufacturer</th>
                    <td>{[product.manufacturer_name, product.manufacturer_address].filter(Boolean).join(", ")}</td>
                  </tr>
                ) : null}
                {product.packer_importer_name || product.packer_importer_address ? (
                  <tr>
                    <th>Packer / Importer</th>
                    <td>{[product.packer_importer_name, product.packer_importer_address].filter(Boolean).join(", ")}</td>
                  </tr>
                ) : null}
                {product.mfg_month_year ? (
                  <tr><th>Month &amp; Year of Manufacture</th><td>{product.mfg_month_year}</td></tr>
                ) : null}
                {product.hsn_code ? (
                  <tr><th>HSN Code</th><td>{product.hsn_code}{product.gst_rate !== null && product.gst_rate !== undefined ? ` (GST ${product.gst_rate}%)` : ""}</td></tr>
                ) : null}
                {product.consumer_care || product.seller_phone || product.seller_email ? (
                  <tr>
                    <th>Consumer Care</th>
                    <td>{product.consumer_care || [product.seller_phone, product.seller_email].filter(Boolean).join(" · ")}</td>
                  </tr>
                ) : null}
                {product.seller_business_name || product.seller_name ? (
                  <tr>
                    <th>Seller Business Details</th>
                    <td>
                      {[
                        product.seller_business_name || product.seller_name,
                        product.seller_full_address,
                        product.seller_gstin ? `GSTIN: ${product.seller_gstin}` : null,
                        product.seller_msme ? `MSME: ${product.seller_msme}` : null,
                        product.seller_website,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </td>
                  </tr>
                ) : null}
                {product.return_policy ? (
                  <tr><th>Returns, Refunds &amp; Exchange</th><td>{product.return_policy}</td></tr>
                ) : null}
                {product.warranty_period || product.warranty_terms ? (
                  <tr><th>Warranty Policy</th><td>{[product.warranty_period, product.warranty_terms].filter(Boolean).join(" — ")}</td></tr>
                ) : null}
                <tr>
                  <th>Payment Methods</th>
                  <td>UPI, Cards, Net Banking, and approved marketplace settlement methods via checkout</td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      </div>

      {/* Related Products */}
      {relatedProducts.length > 0 ? (
        <section className="fs-pdp-related" aria-labelledby="pdp-related-heading">
          <SectionHeader
            id="pdp-related-heading"
            title={`Related products in ${product.cat_name || "this category"}`}
            seeAllHref={breadcrumbs[breadcrumbs.length - 1]?.href}
            seeAllLabel="View category"
          />
          <Rail ariaLabel={`Related products in ${product.cat_name || "this category"}`}>
            {relatedProducts.map(
              (sim: {
                id: string;
                name: string;
                brand?: string;
                slug?: string;
                code?: string;
                href: string;
                price_paise: number;
                in_stock?: boolean;
                cover: { src: string; srcSet?: string; alt: string } | null;
              }) => (
                <ProductCard
                  key={sim.id}
                  product={{
                    id: sim.id,
                    name: sim.name,
                    brand: sim.brand || "",
                    slug: sim.slug || sim.id,
                    code: sim.code || "",
                    href: sim.href,
                    price_paise: sim.price_paise,
                    in_stock: typeof sim.in_stock === "boolean" ? sim.in_stock : true,
                    cover: sim.cover,
                  }}
                />
              ),
            )}
          </Rail>
        </section>
      ) : null}
    </Shell>
  );
}
