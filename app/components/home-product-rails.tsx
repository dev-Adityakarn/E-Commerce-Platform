import React from "react";
import { SectionHeader } from "./ui/section-header";
import { Rail } from "./ui/rail";
import { ProductCard } from "./product-card";
import type { HomeProductRailData } from "../lib/home-merchandising";

export function HomeProductRails({ rails }: { rails: HomeProductRailData[] }) {
  if (!rails || rails.length === 0) return null;

  return (
    <>
      {rails.map((rail) => {
        if (!rail.products || rail.products.length === 0) return null;
        const headingId = `${rail.id}-heading`;
        return (
          <section
            key={rail.id}
            id={rail.id}
            className="fs-home-section"
            aria-labelledby={headingId}
          >
            <SectionHeader
              id={headingId}
              title={rail.title}
              subtitle={rail.subtitle}
              seeAllHref={rail.seeAllHref}
            />
            <Rail ariaLabel={rail.title}>
              {rail.products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </Rail>
          </section>
        );
      })}
    </>
  );
}
