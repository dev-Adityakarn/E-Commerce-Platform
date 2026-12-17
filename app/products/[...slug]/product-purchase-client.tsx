"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Minus, Plus, ShoppingCart, Zap } from "lucide-react";
import { useViewer } from "../../components/cart-provider";

type OfferOption = {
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
};

function formatINR(paise: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

export function ProductPurchaseClient({
  productId,
  moq,
  offers,
}: {
  productId: string;
  moq: number;
  offers: OfferOption[];
}) {
  const router = useRouter();
  const { setCartCount } = useViewer();
  const initialOffer = offers.find((o) => o.units > 0) || offers[0] || null;
  const [selectedOfferId, setSelectedOfferId] = useState(initialOffer?.id || "");
  const activeOffer = offers.find((o) => o.id === selectedOfferId) || initialOffer;

  const minQty = Math.max(1, Number(moq || 1));
  const maxStock = Math.max(minQty, Number(activeOffer?.units || 0));
  const [qty, setQty] = useState(minQty);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      navigator.sendBeacon?.(
        "/api/search/events",
        new Blob([JSON.stringify({ type: "view", productId })], {
          type: "application/json",
        }),
      );
    } catch {
      // Non-blocking view telemetry
    }
  }, [productId]);

  const canBuy = Boolean(activeOffer && activeOffer.units >= minQty);

  async function submitCart(buyNow: boolean) {
    if (!activeOffer || !canBuy || busy) return;
    setBusy(true);
    setError("");
    setAdded(false);
    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add",
          offer: activeOffer.id,
          quantity: qty,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to add item to cart.");
      } else {
        if (typeof data.count === "number") setCartCount(data.count);
        if (buyNow) {
          router.push("/cart");
        } else {
          setAdded(true);
        }
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pdp-buy-box">
      {offers.length > 1 ? (
        <div className="pdp-offer-select">
          <label htmlFor="pdp-offer-picker">Select seller offer</label>
          <select
            id="pdp-offer-picker"
            value={activeOffer?.id || ""}
            onChange={(e) => setSelectedOfferId(e.target.value)}
          >
            {offers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.seller} — {formatINR(o.price_paise + o.shipping_paise)}{" "}
                ({o.units > 0 ? `${o.units} in stock` : "Out of stock"})
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="pdp-qty-row">
        <div className="pdp-qty-ctrl" role="group" aria-label="Quantity selector">
          <button
            type="button"
            aria-label="Decrease quantity"
            disabled={!canBuy || qty <= minQty}
            onClick={() => setQty((q) => Math.max(minQty, q - 1))}
          >
            <Minus size={16} />
          </button>
          <input
            type="number"
            aria-label="Quantity"
            min={minQty}
            max={maxStock}
            value={qty}
            disabled={!canBuy}
            onChange={(e) => {
              const v = Math.floor(Number(e.target.value) || minQty);
              setQty(Math.max(minQty, Math.min(maxStock, v)));
            }}
          />
          <button
            type="button"
            aria-label="Increase quantity"
            disabled={!canBuy || qty >= maxStock}
            onClick={() => setQty((q) => Math.min(maxStock, q + 1))}
          >
            <Plus size={16} />
          </button>
        </div>
        {minQty > 1 ? (
          <span className="pdp-moq-note">Min. order qty: {minQty}</span>
        ) : null}
      </div>

      <div className="pdp-cta-row">
        <button
          type="button"
          className="buy pdp-btn-primary"
          disabled={!canBuy || busy}
          onClick={() => void submitCart(false)}
        >
          <ShoppingCart size={17} aria-hidden="true" />
          <span>{busy ? "Adding..." : "Add to Cart"}</span>
        </button>
        <button
          type="button"
          className="secondary pdp-btn-secondary"
          disabled={!canBuy || busy}
          onClick={() => void submitCart(true)}
        >
          <Zap size={17} aria-hidden="true" />
          <span>Buy Now</span>
        </button>
      </div>

      {added ? (
        <p role="status" className="pdp-added-msg">
          Added {qty} item{qty === 1 ? "" : "s"} to cart. <Link href="/cart">Go to cart →</Link>
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="pdp-error-msg">
          {error}
        </p>
      ) : null}

      {/* Mobile sticky CTA bar — also hides bottom nav cleanly via data-fixed-bottom-bar */}
      <div className="pdp-mobile-fixed-cta" data-fixed-bottom-bar="true">
        <button
          type="button"
          className="buy pdp-btn-primary"
          disabled={!canBuy || busy}
          onClick={() => void submitCart(false)}
        >
          {busy ? "Adding..." : "Add to Cart"}
        </button>
        <button
          type="button"
          className="secondary pdp-btn-secondary"
          disabled={!canBuy || busy}
          onClick={() => void submitCart(true)}
        >
          Buy Now
        </button>
      </div>
    </div>
  );
}
