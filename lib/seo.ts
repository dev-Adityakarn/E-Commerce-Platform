import type { Metadata } from "next";
import { getSiteName, getSiteUrl, isIndexingEnabled } from "./site-config.mjs";

export function siteUrl(path: string) {
  const origin = new URL(getSiteUrl());
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return origin.origin + path;
}

export function buildCategoryTitle(
  h1: string,
  metaTitle?: string | null,
): string {
  const siteName = getSiteName();
  if (metaTitle && metaTitle.trim()) return metaTitle.trim();
  const full = `${h1}: Price in India, Buy from Manufacturers | ${siteName}`;
  if (full.length <= 60) return full;
  return `${h1}: Price in India | ${siteName}`;
}

export function buildProductTitle(
  title: string,
  metaTitle?: string | null,
): string {
  const siteName = getSiteName();
  if (metaTitle && metaTitle.trim()) return metaTitle.trim();
  return `${title} – Price in India | ${siteName}`;
}

export function publicPage(
  title: string,
  path: string,
  description?: string,
  options: { rawTitle?: boolean; noindex?: boolean } = {},
): Metadata {
  const siteName = getSiteName();
  const indexingOn = isIndexingEnabled() && !options.noindex;
  return {
    title: {
      absolute: options.rawTitle ? title : `${title} | ${siteName}`,
    },
    description,
    alternates: { canonical: siteUrl(path) },
    robots: { index: indexingOn, follow: !options.noindex || true },
  };
}

export function breadcrumbJsonLd(
  crumbs: { name: string; href: string }[],
) {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: c.name,
      item: siteUrl(c.href),
    })),
  }).replace(/</g, "\\u003c");
}

export function offerData(
  seller: string,
  deliveredPaise: number,
  available: number,
  opts: {
    url?: string;
    shippingPaise?: number;
    hasReturnPolicy?: boolean;
  } = {},
) {
  const offer: Record<string, unknown> = {
    "@type": "Offer",
    price: (deliveredPaise / 100).toFixed(2),
    priceCurrency: "INR",
    seller: { "@type": "Organization", name: seller },
    availability:
      "https://schema.org/" + (available > 0 ? "InStock" : "OutOfStock"),
  };
  if (opts.url) offer.url = siteUrl(opts.url);
  if (typeof opts.shippingPaise === "number") {
    offer.shippingDetails = {
      "@type": "OfferShippingDetails",
      shippingDestination: { "@type": "DefinedRegion", addressCountry: "IN" },
      shippingRate: {
        "@type": "MonetaryAmount",
        value: (opts.shippingPaise / 100).toFixed(2),
        currency: "INR",
      },
    };
  }
  if (opts.hasReturnPolicy) {
    offer.hasMerchantReturnPolicy = {
      "@type": "MerchantReturnPolicy",
      applicableCountry: "IN",
      returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    };
  }
  return offer;
}

export function productJson(
  inputOrName:
    | string
    | {
        name: string;
        description: string;
        path: string;
        brand?: string | null;
        mpn?: string | null;
        gtin?: string | null;
        sku?: string | null;
        images?: string[];
        offers: Record<string, unknown>[];
        aggregateRating?: { ratingValue: number; reviewCount: number } | null;
      },
  description?: string,
  path?: string,
  offers?: ReturnType<typeof offerData>[],
) {
  if (typeof inputOrName === "string") {
    return JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Product",
      name: inputOrName,
      description,
      url: siteUrl(path || "/"),
      offers: offers || [],
    }).replace(/</g, "\\u003c");
  }

  const doc: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: inputOrName.name,
    description: inputOrName.description,
    url: siteUrl(inputOrName.path),
    offers:
      inputOrName.offers.length === 1 ? inputOrName.offers[0] : inputOrName.offers,
  };
  if (inputOrName.brand) {
    doc.brand = { "@type": "Brand", name: inputOrName.brand };
  }
  if (inputOrName.mpn) doc.mpn = inputOrName.mpn;
  if (inputOrName.gtin) doc.gtin = inputOrName.gtin;
  if (inputOrName.sku) doc.sku = inputOrName.sku;
  if (inputOrName.images && inputOrName.images.length > 0) {
    doc.image = inputOrName.images.map((u) => siteUrl(u));
  }
  if (
    inputOrName.aggregateRating &&
    inputOrName.aggregateRating.reviewCount > 0
  ) {
    doc.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: inputOrName.aggregateRating.ratingValue,
      reviewCount: inputOrName.aggregateRating.reviewCount,
    };
  }
  return JSON.stringify(doc).replace(/</g, "\\u003c");
}
