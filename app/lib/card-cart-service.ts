/**
 * Storefront cart quantity service contract & Phase 1A Step 4 adapter.
 *
 * Uses the existing POST /api/cart (`add` | `remove`) and GET /api/cart endpoints.
 * Note: Atomic server-side exact-quantity `action: "set"` (`lib/checkout.mjs`) is
 * deferred to Step 5 authorization. Intermediate decrements above MOQ currently
 * invoke `remove` followed by `add(targetQty)` against /api/cart and reconcile
 * against server state on error.
 */

export type CartMutationResult = {
  ok: boolean;
  count?: number;
  quantitiesByOffer?: Record<string, number>;
  error?: string;
};

export async function fetchCartQuantities(): Promise<{
  count: number;
  quantitiesByOffer: Record<string, number>;
}> {
  const res = await fetch("/api/cart", { cache: "no-store" });
  if (!res.ok) {
    throw new Error("Unable to fetch cart");
  }
  const data = await res.json();
  const map: Record<string, number> = {};
  const lines = Array.isArray(data?.cart?.lines) ? data.cart.lines : [];
  for (const line of lines) {
    if (line?.id && typeof line.units === "number" && line.units > 0) {
      map[String(line.id)] = line.units;
    }
  }
  return {
    count: typeof data?.count === "number" ? data.count : 0,
    quantitiesByOffer: map,
  };
}

export async function addOfferUnits(offerId: string, quantity = 1): Promise<CartMutationResult> {
  const res = await fetch("/api/cart", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "add", offer: offerId, quantity }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { ok: false, error: data.error || "Unable to add item." };
  }
  const synced = await fetchCartQuantities().catch(() => null);
  return {
    ok: true,
    count: synced?.count ?? data.count,
    quantitiesByOffer: synced?.quantitiesByOffer,
  };
}

export async function removeOfferLine(offerId: string): Promise<CartMutationResult> {
  const res = await fetch("/api/cart", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "remove", offer: offerId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { ok: false, error: data.error || "Unable to update item." };
  }
  const synced = await fetchCartQuantities().catch(() => null);
  return {
    ok: true,
    count: synced?.count ?? data.count,
    quantitiesByOffer: synced?.quantitiesByOffer,
  };
}

/**
 * Step 4 adapter for setting an offer to `targetQty` (0 removes the line).
 * Step 5 will replace the multi-step fallback with atomic `action: "set"`.
 */
export async function setOfferUnits(
  offerId: string,
  currentQty: number,
  targetQty: number,
): Promise<CartMutationResult> {
  if (targetQty <= 0) {
    return removeOfferLine(offerId);
  }
  if (targetQty > currentQty) {
    return addOfferUnits(offerId, targetQty - currentQty);
  }
  if (targetQty === currentQty) {
    return { ok: true };
  }
  // Decrement while keeping > 0: remove line then re-add targetQty
  const rm = await fetch("/api/cart", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "remove", offer: offerId }),
  });
  if (!rm.ok) {
    const data = await rm.json().catch(() => ({}));
    return { ok: false, error: data.error || "Unable to update quantity." };
  }
  return addOfferUnits(offerId, targetQty);
}
