"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { SearchForm } from "./search-form";
import { DesktopHeaderActions } from "./components/desktop-header-actions";
import { useViewer } from "./components/cart-provider";
import { PincodeSelector } from "./components/pincode-selector";
import {
  HomeCategoryStrip,
  type HomeStripItem,
} from "./components/home-category-strip";
import type { NavDepartmentItem } from "./components/department-tabs";

export function ShopHeader({
  home = false,
  query = "",
  stripItems = [],
  departments = [],
  activeDepartmentSlug = null,
}: {
  home?: boolean;
  query?: string;
  stripItems?: HomeStripItem[];
  departments?: NavDepartmentItem[];
  activeDepartmentSlug?: string | null;
}) {
  void departments;
  void activeDepartmentSlug;
  const { siteName, logoPath } = useViewer();
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [compactViewport, setCompactViewport] = useState(false);
  const [mobileSearchFixed, setMobileSearchFixed] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const sync = () => setCompactViewport(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !compactViewport) {
      setMobileSearchFixed(false);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setMobileSearchFixed(!entry.isIntersecting);
        }
      },
      { threshold: 0 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [compactViewport]);

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <div ref={sentinelRef} className="hdr-scroll-sentinel" aria-hidden="true" />

      <header className="site-header-block">
        <div className="hdr-top-band">
          <div className="fs-container shopbar">
            <Link className="wordmark" href="/" aria-label={`${siteName} home`}>
              <img
                src={logoPath}
                alt=""
                width={24}
                height={24}
                className="wordmark-logo"
              />
              {siteName === "FolioSupply" ? (
                <span>
                  Folio<em>Supply</em>
                </span>
              ) : (
                <span>{siteName}</span>
              )}
            </Link>

            <PincodeSelector />

            <div className={`topsearch-slot ${mobileSearchFixed ? "is-fixed-mobile" : ""}`}>
              <div className="topsearch-fixed-frame">
                <SearchForm home={home} query={query} />
              </div>
            </div>

            <DesktopHeaderActions />
          </div>
        </div>

      {stripItems.length > 0 ? <HomeCategoryStrip items={stripItems} /> : null}
    </header>
    </>
  );
}
