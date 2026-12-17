"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, LayoutGrid, ShoppingBag } from "lucide-react";
import { CategoryIconBadge } from "../admin/components/category-icon";
import { formatConciseCategoryName } from "../lib/category-display";

export type StripItem = {
  id: string;
  label: string;
  icon: string;
  href: string;
};

export type HomeStripItem = StripItem;

export function HomeCategoryStrip({ items }: { items: StripItem[] }) {
  const pathname = usePathname() || "/";
  const trackRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const update = () => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      setCanLeft(el.scrollLeft > 4);
      setCanRight(maxScroll - el.scrollLeft > 4);
    };
    update();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      ro?.disconnect();
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [items.length]);

  function scrollByDir(dir: -1 | 1) {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.6), behavior: "smooth" });
    setTimeout(() => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      setCanLeft(el.scrollLeft > 4);
      setCanRight(maxScroll - el.scrollLeft > 4);
    }, 320);
  }

  const isForYouActive = pathname === "/";
  const isAllCategoriesActive = pathname === "/categories";

  return (
    <div className="home-cat-strip-wrap">
      <nav className="fs-container home-cat-strip-inner" aria-label="Shop by category">
        {canLeft ? (
          <button
            type="button"
            className="strip-arrow strip-arrow-left"
            aria-label="Scroll categories left"
            onClick={() => scrollByDir(-1)}
          >
            <span className="strip-arrow-circle">
              <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
            </span>
          </button>
        ) : null}

        <div ref={trackRef} className="home-cat-strip-track">
          <Link
            href="/"
            className={`strip-item ${isForYouActive ? "is-active" : ""}`}
            aria-current={isForYouActive ? "page" : undefined}
          >
            <span className="strip-icon-box" aria-hidden="true">
              <ShoppingBag size={20} strokeWidth={1.75} />
            </span>
            <span className="strip-label">For You</span>
          </Link>

          {items.map((item) => {
            const baseSlugPath = item.href.replace(/\/\d+$/, "");
            const isItemActive =
              pathname === item.href ||
              (baseSlugPath.startsWith("/categories/") && pathname.startsWith(`${baseSlugPath}/`));
            const displayLabel = formatConciseCategoryName(item.label);
            return (
              <Link
                key={item.id}
                href={item.href}
                className={`strip-item ${isItemActive ? "is-active" : ""}`}
                aria-current={isItemActive ? "page" : undefined}
                title={displayLabel !== item.label ? item.label : undefined}
              >
                <span className="strip-icon-box" aria-hidden="true">
                  <CategoryIconBadge icon={item.icon} size={20} />
                </span>
                <span className="strip-label">{displayLabel}</span>
              </Link>
            );
          })}

          <Link
            href="/categories"
            className={`strip-item ${isAllCategoriesActive ? "is-active" : ""}`}
            aria-current={isAllCategoriesActive ? "page" : undefined}
          >
            <span className="strip-icon-box" aria-hidden="true">
              <LayoutGrid size={20} strokeWidth={1.75} />
            </span>
            <span className="strip-label">All categories</span>
          </Link>
        </div>

        {canRight ? (
          <button
            type="button"
            className="strip-arrow strip-arrow-right"
            aria-label="Scroll categories right"
            onClick={() => scrollByDir(1)}
          >
            <span className="strip-arrow-circle">
              <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
            </span>
          </button>
        ) : null}
      </nav>
    </div>
  );
}
