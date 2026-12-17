import React from "react";
import Link from "next/link";
import { SectionHeader } from "./ui/section-header";
import type { HomeBrandTileItem } from "../lib/home-merchandising";

export function HomeBrandShelf({ brands }: { brands: HomeBrandTileItem[] }) {
  if (!brands || brands.length === 0) return null;

  return (
    <section
      className="fs-home-section"
      aria-labelledby="home-brands-heading"
    >
      <SectionHeader
        id="home-brands-heading"
        title="Shop by brand"
        subtitle="Approved brands with live listings"
        seeAllHref="/search"
      />
      <div className="fs-brands-grid">
        {brands.map((brand) => (
          <Link key={brand.id} href={brand.href} className="fs-brand-tile">
            <span className="fs-brand-mark">{brand.name}</span>
            <span className="fs-brand-meta">
              {brand.sampleCategoryName} · {brand.liveCount}{" "}
              {brand.liveCount === 1 ? "listing" : "listings"}
            </span>
            <span className="fs-brand-cta">Browse brand ›</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
