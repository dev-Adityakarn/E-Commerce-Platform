"use client";

import React, { useEffect, useState } from "react";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Chip } from "../components/ui/chip";
import { Price } from "../components/ui/price";
import { Rating } from "../components/ui/rating";
import { QuantityStepper } from "../components/ui/quantity-stepper";
import { SectionHeader } from "../components/ui/section-header";
import { Rail } from "../components/ui/rail";
import { Tabs } from "../components/ui/tabs";
import { SkeletonCard, SkeletonLine } from "../components/ui/skeleton";
import { CategoryTile } from "../components/category-tile";
import { ProductCard, type ProductCardData } from "../components/product-card";

const TOKEN_VARS = [
  { name: "--bg-page", label: "Page Background" },
  { name: "--surface-primary", label: "Surface" },
  { name: "--surface-subtle", label: "Surface Subtle" },
  { name: "--surface-tint", label: "Surface Tint" },
  { name: "--brand-primary", label: "Brand Primary" },
  { name: "--brand-primary-hover", label: "Brand Hover" },
  { name: "--ink-primary", label: "Ink Primary" },
  { name: "--ink-secondary", label: "Ink Secondary" },
  { name: "--ink-muted", label: "Ink Muted" },
  { name: "--color-success", label: "Success" },
  { name: "--color-success-bg", label: "Success Bg" },
  { name: "--color-danger", label: "Danger" },
  { name: "--color-danger-bg", label: "Danger Bg" },
  { name: "--border-subtle", label: "Border Subtle" },
  { name: "--border-default", label: "Border Default" },
  { name: "--footer-bg", label: "Footer Bg" },
];

export function DesignSystemClient({
  actorEmail,
  sampleProducts,
}: {
  actorEmail: string;
  sampleProducts: ProductCardData[];
}) {
  const [resolvedTokens, setResolvedTokens] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState("overview");
  const [demoQty, setDemoQty] = useState(2);
  const [activeChip, setActiveChip] = useState("all");

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      const cs = getComputedStyle(document.documentElement);
      const out: Record<string, string> = {};
      for (const t of TOKEN_VARS) {
        out[t.name] = cs.getPropertyValue(t.name).trim();
      }
      setResolvedTokens(out);
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="ds-page">
      <div className="ds-head">
        <div>
          <Badge tone="brand">Internal · Admin Only · Noindex</Badge>
          <h1 className="ds-h1">FolioSupply Design System</h1>
          <p className="ds-subtitle">
            Live design tokens and reusable storefront UI primitives ({actorEmail}). All values read dynamically from <code>app/tokens.css</code>.
          </p>
        </div>
      </div>

      <section className="ds-section">
        <SectionHeader title="Color Tokens" badge={`${TOKEN_VARS.length} CSS variables`} />
        <div className="ds-token-grid">
          {TOKEN_VARS.map((t) => (
            <div key={t.name} className="ds-token-card">
              <div
                className="ds-swatch"
                style={{ backgroundColor: `var(${t.name})` }}
                aria-hidden="true"
              />
              <div className="ds-token-meta">
                <strong>{t.label}</strong>
                <code>{t.name}</code>
                <span>{resolvedTokens[t.name] || "computed in browser"}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="ds-section">
        <SectionHeader title="Typography, Spacing & Radii" />
        <div className="ds-grid-2">
          <div className="ds-panel">
            <h3 className="ds-panel-title">Type Hierarchy</h3>
            <div className="ds-type-stack">
              <div style={{ fontSize: "var(--t-32)", fontWeight: 700, lineHeight: 1.15 }}>
                32px Display Headline
              </div>
              <div style={{ fontSize: "var(--t-24)", fontWeight: 600, lineHeight: 1.2 }}>
                24px Page Title
              </div>
              <div style={{ fontSize: "var(--t-20)", fontWeight: 600, lineHeight: 1.25 }}>
                20px Section Header
              </div>
              <div style={{ fontSize: "var(--t-16)", fontWeight: 600, lineHeight: 1.35 }}>
                16px Price &amp; Card Accent
              </div>
              <div style={{ fontSize: "var(--t-14)", lineHeight: 1.45 }}>
                14px Body Copy &amp; Product Titles
              </div>
              <div style={{ fontSize: "var(--t-12)", color: "var(--ink-muted)" }}>
                12px Caption, Specs, Brand &amp; Badge
              </div>
            </div>
          </div>

          <div className="ds-panel">
            <h3 className="ds-panel-title">Buttons, Badges &amp; Chips</h3>
            <div className="ds-stack-row">
              <Button variant="primary" size={48}>
                Primary 48
              </Button>
              <Button variant="primary" size={40}>
                Primary 40
              </Button>
              <Button variant="secondary" size={40}>
                Secondary 40
              </Button>
              <Button variant="text" size={32}>
                Text Action
              </Button>
            </div>
            <div className="ds-stack-row" style={{ marginTop: 14 }}>
              <Badge tone="neutral">Neutral</Badge>
              <Badge tone="brand">Brand</Badge>
              <Badge tone="success">14% off</Badge>
              <Badge tone="danger">Out of stock</Badge>
            </div>
            <div className="ds-stack-row" style={{ marginTop: 14 }}>
              <Chip
                label="All specs"
                active={activeChip === "all"}
                onClick={() => setActiveChip("all")}
              />
              <Chip
                label="LiFePO4 3.2V"
                active={activeChip === "lfp"}
                onClick={() => setActiveChip("lfp")}
              />
              <Chip
                label="In stock only"
                active={false}
                removable
                onClick={() => {}}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="ds-section">
        <SectionHeader title="Price, Rating, Stepper & Tabs" />
        <div className="ds-grid-2">
          <div className="ds-panel">
            <h3 className="ds-panel-title">Price &amp; Verified Rating</h3>
            <div className="ds-type-stack">
              <Price
                pricePaise={179900}
                mrpPaise={219900}
                priorPricePaise={199900}
                discountPercent={10}
                moq={5}
                bulkHint="Bulk pricing available for 20+ units"
              />
              <Rating rating={4.5} reviewCount={128} />
              <Rating rating={null} reviewCount={0} />
            </div>
          </div>

          <div className="ds-panel">
            <h3 className="ds-panel-title">Quantity Stepper &amp; Tabs</h3>
            <div className="ds-stack-row">
              <div style={{ position: "relative", width: 120, height: 52, background: "var(--surface-subtle)", borderRadius: "var(--radius-ctrl)" }}>
                <QuantityStepper
                  qty={demoQty}
                  stockQty={10}
                  canQuickAdd
                  inStock
                  href="/categories"
                  productName="Sample item"
                  onAdd={() => setDemoQty(1)}
                  onIncrement={() => setDemoQty((q) => Math.min(10, q + 1))}
                  onDecrement={() => setDemoQty((q) => Math.max(0, q - 1))}
                />
              </div>
              <div style={{ position: "relative", width: 120, height: 52, background: "var(--surface-subtle)", borderRadius: "var(--radius-ctrl)" }}>
                <QuantityStepper
                  qty={0}
                  optionCount={3}
                  canQuickAdd={false}
                  inStock
                  href="/categories"
                  productName="Multi-option item"
                />
              </div>
              <div style={{ position: "relative", width: 120, height: 52, background: "var(--surface-subtle)", borderRadius: "var(--radius-ctrl)" }}>
                <QuantityStepper
                  qty={0}
                  inStock={false}
                  href="/categories"
                  productName="Unavailable item"
                />
              </div>
            </div>

            <div style={{ marginTop: 16 }}>
              <Tabs
                variant="underline"
                ariaLabel="Sample tabs"
                activeId={activeTab}
                onSelect={setActiveTab}
                items={[
                  { id: "overview", label: "Overview" },
                  { id: "specs", label: "Specs", count: 8 },
                  { id: "sellers", label: "Sellers", count: 3 },
                ]}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="ds-section">
        <SectionHeader title="Category Tiles & Horizontal Product Rail" seeAllHref="/categories" />
        <div className="ds-cat-sample-grid">
          <CategoryTile name="Batteries" href="/categories" icon="BatteryCharging" countLabel="LFP & NMC" />
          <CategoryTile name="Smart BMS" href="/categories" icon="Cpu" countLabel="4S–24S" />
          <CategoryTile name="Solar ESS" href="/categories" icon="Sun" countLabel="Inverters" />
          <CategoryTile name="Soldering" href="/categories" icon="Wrench" countLabel="Stations" />
          <CategoryTile name="Drinkware" href="/categories" icon="Coffee" countLabel="Insulated" />
          <CategoryTile name="All Categories" href="/categories" icon="LayoutGrid" />
        </div>

        {sampleProducts.length > 0 ? (
          <div style={{ marginTop: 24 }}>
            <Rail ariaLabel="Sample products">
              {sampleProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </Rail>
          </div>
        ) : null}
      </section>

      <section className="ds-section">
        <SectionHeader title="Loading Skeletons" />
        <div className="ds-grid-4">
          <SkeletonCard />
          <SkeletonCard />
          <div className="ds-panel" style={{ gridColumn: "span 2" }}>
            <SkeletonLine width="40%" height={18} />
            <div style={{ height: 10 }} />
            <SkeletonLine width="92%" height={14} />
            <div style={{ height: 8 }} />
            <SkeletonLine width="78%" height={14} />
          </div>
        </div>
      </section>
    </div>
  );
}
