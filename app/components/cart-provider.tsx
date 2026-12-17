"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import {
  fetchCartQuantities,
  setOfferUnits,
} from "../lib/card-cart-service";
import {
  PINCODE_EVENT_NAME,
  readStoredPincode,
  writeStoredPincode,
} from "../lib/pincode";

export type ViewerAccount = {
  id: string;
  name: string;
  firstName: string;
  email: string;
  mobile: string;
  isAdminStaff: boolean;
} | null;

type ViewerContextValue = {
  account: ViewerAccount;
  cartCount: number;
  setCartCount: (n: number) => void;
  refreshCartCount: () => Promise<void>;
  cartItemsByOffer: Record<string, number>;
  updateOfferQuantity: (
    offerId: string,
    targetQty: number,
  ) => Promise<{ ok: boolean; error?: string }>;
  pincode: string;
  setPincode: (next: string) => void;
  siteName: string;
  logoPath: string;
};

const ViewerContext = createContext<ViewerContextValue>({
  account: null,
  cartCount: 0,
  setCartCount: () => {},
  refreshCartCount: async () => {},
  cartItemsByOffer: {},
  updateOfferQuantity: async () => ({ ok: false, error: "Cart unavailable" }),
  pincode: "",
  setPincode: () => {},
  siteName: "FolioSupply",
  logoPath: "/logo.svg",
});

function subscribePincode(onStoreChange: () => void) {
  window.addEventListener(PINCODE_EVENT_NAME, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(PINCODE_EVENT_NAME, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

export function CartProvider({
  initialAccount,
  initialCartCount,
  siteName,
  logoPath,
  children,
}: {
  initialAccount: ViewerAccount;
  initialCartCount: number;
  siteName: string;
  logoPath: string;
  children: React.ReactNode;
}) {
  const [prevPropCount, setPrevPropCount] = useState(initialCartCount);
  const [cartCount, setCartCount] = useState(initialCartCount);
  const [cartItemsByOffer, setCartItemsByOffer] = useState<Record<string, number>>({});
  const pincode = useSyncExternalStore(subscribePincode, readStoredPincode, () => "");

  if (initialCartCount !== prevPropCount) {
    setPrevPropCount(initialCartCount);
    setCartCount(initialCartCount);
  }

  const refreshCartCount = useCallback(async () => {
    try {
      const { quantitiesByOffer, count } = await fetchCartQuantities();
      setCartItemsByOffer(quantitiesByOffer);
      setCartCount(count);
    } catch {
      // Ignore transient offline refresh failure.
    }
  }, []);

  const updateOfferQuantity = useCallback(
    async (offerId: string, targetQty: number) => {
      const currentQty = cartItemsByOffer[offerId] || 0;
      const res = await setOfferUnits(offerId, currentQty, targetQty);
      if (res.ok) {
        if (res.quantitiesByOffer) setCartItemsByOffer(res.quantitiesByOffer);
        if (typeof res.count === "number") setCartCount(res.count);
        window.dispatchEvent(
          new CustomEvent("folio:cart", {
            detail: { count: res.count, quantitiesByOffer: res.quantitiesByOffer },
          }),
        );
        return { ok: true };
      }
      return { ok: false, error: res.error || "Could not update cart" };
    },
    [cartItemsByOffer],
  );

  const setPincode = useCallback((next: string) => {
    writeStoredPincode(next);
  }, []);

  useEffect(() => {
    if (initialCartCount > 0) {
      void fetchCartQuantities()
        .then(({ quantitiesByOffer, count }) => {
          setCartItemsByOffer(quantitiesByOffer);
          setCartCount(count);
        })
        .catch(() => {});
    }

    const onCartEvent = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          count?: number;
          quantitiesByOffer?: Record<string, number>;
        }>
      ).detail;
      if (detail && detail.quantitiesByOffer) {
        setCartItemsByOffer(detail.quantitiesByOffer);
        if (typeof detail.count === "number") setCartCount(detail.count);
      } else if (detail && typeof detail.count === "number") {
        setCartCount(detail.count);
        void refreshCartCount();
      } else {
        void refreshCartCount();
      }
    };

    window.addEventListener("folio:cart", onCartEvent);
    return () => {
      window.removeEventListener("folio:cart", onCartEvent);
    };
  }, [initialCartCount, refreshCartCount]);

  return (
    <ViewerContext.Provider
      value={{
        account: initialAccount,
        cartCount,
        setCartCount,
        refreshCartCount,
        cartItemsByOffer,
        updateOfferQuantity,
        pincode,
        setPincode,
        siteName,
        logoPath,
      }}
    >
      {children}
    </ViewerContext.Provider>
  );
}

export function useViewer() {
  return useContext(ViewerContext);
}

export function formatCartBadge(count: number): string {
  if (count > 99) return "99+";
  return String(Math.max(0, count));
}
