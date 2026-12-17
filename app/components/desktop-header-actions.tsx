"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, ShoppingCart } from "lucide-react";
import { formatCartBadge, useViewer } from "./cart-provider";

export function DesktopHeaderActions() {
  const pathname = usePathname() || "/";
  const { account, cartCount } = useViewer();
  const [open, setOpen] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const touchOpenedRef = useRef(false);

  function clearCloseTimer() {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function scheduleClose() {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setOpen(false);
    }, 150);
  }

  useEffect(() => {
    const onDocKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onDocKey);
    document.addEventListener("mousedown", onDocClick);
    return () => {
      clearCloseTimer();
      document.removeEventListener("keydown", onDocKey);
      document.removeEventListener("mousedown", onDocClick);
    };
  }, []);

  async function handleLogout() {
    setOpen(false);
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/");
  }

  const greeting = account
    ? account.firstName
      ? `Hello, ${account.firstName}`
      : "Hello"
    : "Hello, sign in";
  const loginReturnUrl = `/login?next=${encodeURIComponent(pathname)}`;
  const accountPrimaryHref = account ? "/account" : loginReturnUrl;

  return (
    <div className="hdr-desktop-only">
      {open ? (
        <div
          className="hdr-account-backdrop"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <div
        ref={wrapRef}
        className="hdr-account-wrap"
        onMouseEnter={() => {
          clearCloseTimer();
          setOpen(true);
        }}
        onMouseLeave={scheduleClose}
      >
        <Link
          href={accountPrimaryHref}
          className="hdr-account-btn"
          aria-label="Account"
          aria-expanded={open}
          aria-haspopup="menu"
          onPointerDown={(e) => {
            if (e.pointerType === "touch" && !open) {
              touchOpenedRef.current = true;
            } else {
              touchOpenedRef.current = false;
            }
          }}
          onClick={(e) => {
            if (touchOpenedRef.current) {
              e.preventDefault();
              touchOpenedRef.current = false;
              clearCloseTimer();
              setOpen(true);
            } else {
              setOpen(false);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              clearCloseTimer();
              setOpen((prev) => !prev);
            }
          }}
        >
          <span className="hdr-top-label">{greeting}</span>
          <span className="hdr-main-label">
            Account <ChevronDown size={14} strokeWidth={2.2} aria-hidden="true" />
          </span>
        </Link>

        {open ? (
          <div className="hdr-account-menu" role="menu" aria-label="Account menu">
            {!account ? (
              <>
                <div className="hdr-account-signin-box">
                  <Link
                    href={loginReturnUrl}
                    className="hdr-signin-cta"
                    role="menuitem"
                    onClick={() => setOpen(false)}
                  >
                    Sign in
                  </Link>
                  <div className="hdr-signup-prompt">
                    New customer?{" "}
                    <Link href="/sign-up" onClick={() => setOpen(false)}>
                      Start here.
                    </Link>
                  </div>
                </div>
                <div className="hdr-menu-divider" />
                <Link
                  href="/account"
                  className="hdr-menu-item"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                >
                  Your Account
                </Link>
                <Link
                  href="/orders"
                  className="hdr-menu-item"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                >
                  Your Orders
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/account"
                  className="hdr-menu-item"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                >
                  Your Account
                </Link>
                <Link
                  href="/orders"
                  className="hdr-menu-item"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                >
                  Your Orders
                </Link>
                {account.isAdminStaff ? (
                  <>
                    <Link
                      href="/admin"
                      className="hdr-menu-item"
                      role="menuitem"
                      onClick={() => setOpen(false)}
                    >
                      Admin Panel
                    </Link>
                    <Link
                      href="/design-system"
                      className="hdr-menu-item"
                      role="menuitem"
                      onClick={() => setOpen(false)}
                    >
                      Design System
                    </Link>
                  </>
                ) : null}
                <div className="hdr-menu-divider" />
                <button
                  type="button"
                  className="hdr-menu-item hdr-menu-signout"
                  role="menuitem"
                  onClick={handleLogout}
                >
                  Sign out
                </button>
              </>
            )}
          </div>
        ) : null}
      </div>

      <Link
        href={account ? "/orders" : "/login?next=%2Forders"}
        className="hdr-orders-link"
      >
        <span className="hdr-top-label">Returns</span>
        <span className="hdr-main-label">&amp; Orders</span>
      </Link>

      <Link className="cartnav" href="/cart" aria-label={`Cart (${cartCount} items)`}>
        <span className="hdr-cart-icon-wrap">
          <ShoppingCart size={20} strokeWidth={2.1} aria-hidden="true" />
          <span className="hdr-cart-count">{formatCartBadge(cartCount)}</span>
        </span>
        <span className="hdr-main-label">Cart</span>
      </Link>
    </div>
  );
}
