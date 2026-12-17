"use client";

import React, { useState } from "react";
import Link from "next/link";
import type { FooterCategory } from "../storefront-footer";

export function HomeSeoSection({
  siteName,
  popularCategories,
}: {
  siteName: string;
  popularCategories: FooterCategory[];
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <section
      className="fs-home-section fs-seo-box"
      aria-labelledby="home-seo-heading"
    >
      <h2 id="home-seo-heading" className="fs-section-title fs-seo-heading">
        Source workshop components, power backup &amp; stationery on {siteName}
      </h2>
      <p className={`fs-seo-copy ${expanded ? "" : "is-clamped"}`}>
        {siteName} connects makers, battery builders, workshops, offices, and studios directly with approved manufacturers and wholesale sellers across India. Every listing shows delivered pricing in INR upfront alongside SKU specifications, stock status, and minimum order quantities.
        {expanded
          ? " Explore EV battery management systems (BMS), battery packs, solar energy storage, bench tools, task lighting, linen notebooks, travel carry, and insulated drinkware."
          : ""}
      </p>
      <button
        type="button"
        className="fs-btn fs-btn-32 fs-btn-text fs-seo-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
      >
        {expanded ? "Show less" : "Read more"}
      </button>

      {popularCategories.length > 0 ? (
        <div className="fs-popular-searches">
          <strong>Popular categories:</strong>
          {popularCategories.map((c) => (
            <Link key={c.id} href={c.href || "/categories"}>
              {c.name}
            </Link>
          ))}
        </div>
      ) : null}
    </section>
  );
}
