"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, LayoutGrid, ShoppingBag } from "lucide-react";
import { CategoryIconBadge } from "../admin/components/category-icon";

export type StripItem = {
  id: string;
  label: string;
  icon: string;
  href: string;
};

export function HomeCategoryStrip({ items }: { items: StripItem[] }) {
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
    window.addEventListener("resize", update);
    return () => {
      ro?.disconnect();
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

  return (
    <div className="home-cat-strip-wrap">
      <nav className="home-cat-strip-inner" aria-label="Shop by category">
        {canLeft ? (
          <button
            type="button"
            className="strip-arrow strip-arrow-left"
            aria-label="Scroll categories left"
            onClick={() => scrollByDir(-1)}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
        ) : null}

        <div
          ref={trackRef}
          className={`home-cat-strip-track ${canLeft ? "fade-left" : ""} ${canRight ? "fade-right" : ""}`}
        >
          <Link href="/" className="strip-item is-active" aria-current="page">
            <span className="strip-icon-box" aria-hidden="true">
              <ShoppingBag size={20} strokeWidth={1.9} />
            </span>
            <span className="strip-label">For You</span>
          </Link>

          {items.map((item) => (
            <Link key={item.id} href={item.href} className="strip-item">
              <span className="strip-icon-box" aria-hidden="true">
                <CategoryIconBadge icon={item.icon} size={20} />
              </span>
              <span className="strip-label">{item.label}</span>
            </Link>
          ))}

          <Link href="/categories" className="strip-item">
            <span className="strip-icon-box" aria-hidden="true">
              <LayoutGrid size={20} strokeWidth={1.9} />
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
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        ) : null}
      </nav>
    </div>
  );
}
