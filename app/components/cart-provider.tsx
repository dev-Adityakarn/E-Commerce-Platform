"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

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
  siteName: string;
  logoPath: string;
};

const ViewerContext = createContext<ViewerContextValue>({
  account: null,
  cartCount: 0,
  setCartCount: () => {},
  refreshCartCount: async () => {},
  siteName: "FolioSupply",
  logoPath: "/logo.svg",
});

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

  if (initialCartCount !== prevPropCount) {
    setPrevPropCount(initialCartCount);
    setCartCount(initialCartCount);
  }

  async function refreshCartCount() {
    try {
      const res = await fetch("/api/cart", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (typeof data.count === "number") {
          setCartCount(data.count);
        }
      }
    } catch {
      // Ignore transient offline refresh failure.
    }
  }

  useEffect(() => {
    const onCartEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ count?: number }>).detail;
      if (detail && typeof detail.count === "number") {
        setCartCount(detail.count);
      } else {
        void refreshCartCount();
      }
    };
    window.addEventListener("folio:cart", onCartEvent);
    return () => window.removeEventListener("folio:cart", onCartEvent);
  }, []);

  return (
    <ViewerContext.Provider
      value={{
        account: initialAccount,
        cartCount,
        setCartCount,
        refreshCartCount,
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
