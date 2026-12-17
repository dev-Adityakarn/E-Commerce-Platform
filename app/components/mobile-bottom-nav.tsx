"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, ShoppingCart, User } from "lucide-react";
import { formatCartBadge, useViewer } from "./cart-provider";

function isHiddenRoute(pathname: string): boolean {
  if (!pathname) return false;
  return (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/work") ||
    pathname.startsWith("/cart") ||
    pathname.startsWith("/checkout") ||
    pathname.startsWith("/quotations")
  );
}

export function MobileBottomNav() {
  const pathname = usePathname() || "/";
  const { account, cartCount } = useViewer();
  const [inputFocused, setInputFocused] = useState(false);
  const [hasProductFixedBar, setHasProductFixedBar] = useState(false);

  useEffect(() => {
    const checkFixedBar = () => {
      setHasProductFixedBar(
        Boolean(document.querySelector("[data-fixed-bottom-bar='true']")),
      );
    };
    checkFixedBar();

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        target.matches(
          "input:not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]), textarea, select, [contenteditable='true']",
        )
      ) {
        setInputFocused(true);
      }
    };
    const onFocusOut = () => {
      setTimeout(() => {
        const active = document.activeElement as HTMLElement | null;
        if (
          active &&
          active.matches(
            "input:not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]), textarea, select, [contenteditable='true']",
          )
        ) {
          setInputFocused(true);
        } else {
          setInputFocused(false);
        }
      }, 60);
    };

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, [pathname]);

  if (isHiddenRoute(pathname) || inputFocused || hasProductFixedBar) {
    return null;
  }

  const isHome = pathname === "/";
  const isCategories = pathname === "/categories" || pathname.startsWith("/categories/");
  const isAccount =
    pathname.startsWith("/account") ||
    pathname.startsWith("/orders") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/sign-up") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/reset-password");
  const isCart = pathname.startsWith("/cart");

  const accountHref = account
    ? "/account"
    : `/login?next=${encodeURIComponent(pathname)}`;

  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile bottom navigation">
      <Link
        href="/"
        className={`mobile-nav-tab ${isHome ? "is-active" : ""}`}
        aria-current={isHome ? "page" : undefined}
      >
        <Home
          size={24}
          strokeWidth={2}
          fill={isHome ? "currentColor" : "none"}
          aria-hidden="true"
        />
        <span>Home</span>
      </Link>
      <Link
        href="/categories"
        className={`mobile-nav-tab ${isCategories ? "is-active" : ""}`}
        aria-current={isCategories ? "page" : undefined}
      >
        <LayoutGrid
          size={24}
          strokeWidth={2}
          fill={isCategories ? "currentColor" : "none"}
          aria-hidden="true"
        />
        <span>Categories</span>
      </Link>
      <Link
        href={accountHref}
        className={`mobile-nav-tab ${isAccount ? "is-active" : ""}`}
        aria-current={isAccount ? "page" : undefined}
      >
        <User
          size={24}
          strokeWidth={2}
          fill={isAccount ? "currentColor" : "none"}
          aria-hidden="true"
        />
        <span>Account</span>
      </Link>
      <Link
        href="/cart"
        className={`mobile-nav-tab ${isCart ? "is-active" : ""}`}
        aria-current={isCart ? "page" : undefined}
      >
        <span className="mobile-cart-icon-wrap">
          <ShoppingCart
            size={24}
            strokeWidth={2}
            fill={isCart ? "currentColor" : "none"}
            aria-hidden="true"
          />
          {cartCount > 0 ? (
            <span className="mobile-cart-badge" aria-label={`${cartCount} items in cart`}>
              {formatCartBadge(cartCount)}
            </span>
          ) : null}
        </span>
        <span>Cart</span>
      </Link>
    </nav>
  );
}
