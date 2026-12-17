"use client";

import React, { useState } from "react";
import Link from "next/link";
import { add } from "../cart/actions";
import { useViewer } from "./cart-provider";

export function AddToCartForm({
  offerId,
  disabled = false,
  ariaLabel,
  label = "Add to cart",
}: {
  offerId: string;
  disabled?: boolean;
  ariaLabel?: string;
  label?: string;
}) {
  const { setCartCount } = useViewer();
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (disabled || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add", offer: offerId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to add item.");
      } else {
        if (typeof data.count === "number") {
          setCartCount(data.count);
        }
        setAdded(true);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form action={add} onSubmit={handleSubmit} className="add-to-cart-form">
      <input type="hidden" name="offer" value={offerId} />
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <button
          type="submit"
          className="buy"
          disabled={disabled || busy}
          aria-label={ariaLabel}
        >
          {busy ? "Adding..." : label}
        </button>
        {added ? (
          <span role="status" style={{ fontSize: 13, color: "var(--color-success)", fontWeight: 600 }}>
            Added! <Link href="/cart">Go to cart</Link>
          </span>
        ) : null}
      </div>
      {error ? (
        <p role="alert" style={{ color: "var(--color-danger)", fontSize: 13, margin: "6px 0 0" }}>
          {error}
        </p>
      ) : null}
    </form>
  );
}
