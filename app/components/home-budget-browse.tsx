"use client";

import React, { useMemo, useState } from "react";
import { SectionHeader } from "./ui/section-header";
import { Tabs } from "./ui/tabs";
import { Rail } from "./ui/rail";
import { ProductCard } from "./product-card";
import type { BudgetBucketData } from "../lib/home-merchandising";

export function HomeBudgetBrowse({
  buckets,
}: {
  buckets: BudgetBucketData[];
}) {
  const [activeId, setActiveId] = useState<string>(() => buckets[0]?.id || "");

  const activeBucket = useMemo(
    () => buckets.find((b) => b.id === activeId) || buckets[0] || null,
    [activeId, buckets],
  );

  if (!activeBucket || buckets.length === 0) return null;

  const tabItems = buckets.map((b) => ({
    id: b.id,
    label: b.label,
    count: b.products.length,
  }));

  return (
    <section
      className="fs-home-section"
      aria-labelledby="home-budget-heading"
    >
      <SectionHeader
        id="home-budget-heading"
        title="Browse by budget"
        seeAllHref={activeBucket.seeAllHref}
      />
      <div className="fs-budget-tabs-wrap">
        <Tabs
          items={tabItems}
          activeId={activeBucket.id}
          onSelect={setActiveId}
          ariaLabel="Budget price ranges"
          variant="underline"
        />
      </div>
      <Rail ariaLabel={`${activeBucket.label} products`}>
        {activeBucket.products.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </Rail>
    </section>
  );
}
