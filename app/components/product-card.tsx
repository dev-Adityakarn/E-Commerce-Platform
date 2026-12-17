"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Package } from "lucide-react";
import { useViewer } from "./cart-provider";
import { Price } from "./ui/price";
import { Rating } from "./ui/rating";
import { QuantityStepper } from "./ui/quantity-stepper";

export type ProductCardData = {
  id: string;
  name: string;
  brand?: string | null;
  category_name?: string | null;
  slug: string;
  code: string;
  href: string;
  description?: string;
  price_paise: number;
  mrp_paise?: number | null;
  prior_price_paise?: number | null;
  discount_percent?: number;
  in_stock: boolean;
  cover?: {
    src: string;
    srcSet?: string;
    alt: string;
    isPlaceholder?: boolean;
  } | null;
  key_specs?: { label: string; value: string }[];
  default_offer_id?: string | null;
  variant_count?: number | null;
  moq?: number | null;
  stock_qty?: number | null;
  bulk_hint?: string | null;
  rating?: number | null;
  review_count?: number | null;
};

function formatConciseCardSpecs(
  keySpecs?: { label: string; value: string }[],
  description?: string,
): { concise: string; full: string } {
  const full =
    keySpecs && keySpecs.length > 0
      ? keySpecs
          .slice(0, 2)
          .map((s) => `${s.label}: ${s.value}`)
          .join(" · ")
      : String(description || "").trim();

  if (!full) return { concise: "", full: "" };

  const compactSource =
    keySpecs && keySpecs.length > 0
      ? keySpecs
          .slice(0, 2)
          .map((s) => s.value)
          .join(" · ")
      : full.split(/[.;]/)[0].trim() || full;

  if (compactSource.length <= 36) {
    return { concise: compactSource, full };
  }
  const slice = compactSource.slice(0, 35);
  const lastSpace = slice.lastIndexOf(" ");
  const trimmed = (lastSpace > 16 ? slice.slice(0, lastSpace) : slice).replace(/[,·:\-\s]+$/, "");
  return { concise: `${trimmed}…`, full };
}

export function ProductCard({
  product,
  priority = false,
  className = "",
  onProductClick,
}: {
  product: ProductCardData;
  priority?: boolean;
  className?: string;
  onProductClick?: (productId: string) => void;
}) {
  const { cartItemsByOffer, updateOfferQuantity } = useViewer();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const offerId = product.default_offer_id || "";
  const variantCount = product.variant_count ?? 1;
  const canQuickAdd = Boolean(offerId) && variantCount === 1;
  const currentQty = offerId ? cartItemsByOffer[offerId] || 0 : 0;
  const moq = Math.max(1, product.moq || 1);

  const { concise: specsConcise, full: specsFull } = formatConciseCardSpecs(
    product.key_specs,
    product.description,
  );

  async function mutateQty(nextQty: number) {
    if (!canQuickAdd || pending) return;
    setPending(true);
    setError(null);
    const res = await updateOfferQuantity(offerId, nextQty);
    setPending(false);
    if (!res.ok) {
      setError(res.error || "Could not update cart");
    }
  }

  return (
    <article
      className={`fs-card ${!product.in_stock ? "is-oos" : ""} ${className}`.trim()}
      data-product-slug={product.slug}
    >
      <div className="fs-card-media-wrap">
        <Link
          href={product.href}
          className="fs-card-img-link"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => onProductClick?.(product.id)}
        >
          {product.cover && !product.cover.isPlaceholder ? (
            <img
              src={product.cover.src}
              srcSet={product.cover.srcSet}
              sizes="(max-width: 640px) 46vw, (max-width: 1024px) 30vw, 240px"
              alt={product.cover.alt || product.name}
              loading={priority ? "eager" : "lazy"}
              decoding="async"
              className="fs-card-img"
            />
          ) : (
            <div className="fs-card-placeholder">
              <Package size={36} strokeWidth={1.5} aria-hidden="true" />
              <span>Catalog photo pending</span>
            </div>
          )}
        </Link>
      </div>

      <QuantityStepper
        qty={currentQty}
        moq={moq}
        stockQty={product.stock_qty}
        inStock={product.in_stock}
        optionCount={variantCount}
        canQuickAdd={canQuickAdd}
        href={product.href}
        productName={product.name}
        pending={pending}
        error={error}
        onAdd={() => mutateQty(moq)}
        onIncrement={() => mutateQty(currentQty + 1)}
        onDecrement={() => mutateQty(currentQty <= moq ? 0 : currentQty - 1)}
      />

      <div className="fs-card-body">
        <div className="fs-card-brand">
          {product.brand || product.category_name || "\u00a0"}
        </div>

        <Link
          href={product.href}
          className="fs-card-title-link"
          onClick={() => onProductClick?.(product.id)}
        >
          <h3 className="fs-card-title">{product.name}</h3>
        </Link>

        <div className="fs-card-specs" title={specsFull || undefined}>
          {specsConcise || "\u00a0"}
        </div>

        <Rating rating={product.rating} reviewCount={product.review_count} />

        <div className="fs-card-foot">
          <Price
            pricePaise={product.price_paise}
            mrpPaise={product.mrp_paise}
            priorPricePaise={product.prior_price_paise}
            discountPercent={product.discount_percent}
            bulkHint={product.bulk_hint}
            moq={moq > 1 ? moq : null}
          />
        </div>
      </div>
    </article>
  );
}
