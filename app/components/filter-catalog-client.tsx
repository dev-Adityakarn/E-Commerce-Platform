"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpDown, SlidersHorizontal, X } from "lucide-react";

export type CatalogProductCard = {
  id: string;
  name: string;
  brand?: string | null;
  slug: string;
  code: string;
  href: string;
  description: string;
  price_paise: number;
  mrp_paise: number | null;
  prior_price_paise?: number | null;
  discount_percent?: number;
  in_stock: boolean;
  cover: { src: string; srcSet?: string; alt: string; isPlaceholder?: boolean } | null;
  key_specs?: { label: string; value: string }[];
};

export type FacetPayload = {
  priceBounds: { min: number; max: number };
  inStockCount: number;
  brands: { slug: string; name: string; count: number }[];
  origins: { name: string; count: number }[];
  categories: { category_number: number; name: string; slug: string; count: number }[];
  specs: (
    | { name: string; type: "choice"; unit: string | null; options: { value: string; count: number }[] }
    | { name: string; type: "range"; unit: string | null; min: number; max: number }
    | { name: string; type: "boolean"; unit: null; count: number }
  )[];
};

export type FilterState = {
  q: string;
  category: string;
  brand: string[];
  origin: string[];
  minPrice: string;
  maxPrice: string;
  inStock: boolean;
  specs: Record<string, string | string[]>;
  sort: string;
  page: number;
};

function formatINR(paise: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

function buildSearchParams(
  state: FilterState,
  opts: { fixedCategoryNumber?: number },
): URLSearchParams {
  const sp = new URLSearchParams();
  if (state.q) sp.set("q", state.q);
  if (!opts.fixedCategoryNumber && state.category) {
    sp.set("category", state.category);
  }
  if (state.brand.length) sp.set("brand", state.brand.join(","));
  if (state.origin.length) sp.set("origin", state.origin.join(","));
  if (state.minPrice) sp.set("min_price", state.minPrice);
  if (state.maxPrice) sp.set("max_price", state.maxPrice);
  if (state.inStock) sp.set("in_stock", "1");
  for (const [k, v] of Object.entries(state.specs)) {
    if (Array.isArray(v) && v.length > 0) {
      sp.set(`f_${k}`, v.join(","));
    } else if (typeof v === "string" && v.trim()) {
      sp.set(`f_${k}`, v.trim());
    }
  }
  if (state.sort && state.sort !== "relevance") sp.set("sort", state.sort);
  if (state.page > 1) sp.set("page", String(state.page));
  return sp;
}

export function FilterCatalogClient({
  mode,
  basePath,
  fixedCategoryNumber,
  initialProducts,
  initialTotal,
  initialFacets,
  initialState,
  initialSearchMeta,
}: {
  mode: "search" | "category";
  basePath: string;
  fixedCategoryNumber?: number;
  initialProducts: CatalogProductCard[];
  initialTotal: number;
  initialFacets: FacetPayload;
  initialState: FilterState;
  initialSearchMeta?: {
    matchedCategory?: { name: string; href: string } | null;
    suggestedChips?: { label: string; key: string; value: string }[];
    didYouMean?: string | null;
    relaxedProducts?: CatalogProductCard[];
    popularCategories?: { name: string; href: string }[];
    searchEventId?: string | null;
    correctionsApplied?: { from: string; to: string }[];
  };
}) {
  const [products, setProducts] = useState<CatalogProductCard[]>(initialProducts);
  const [total, setTotal] = useState(initialTotal);
  const [facets, setFacets] = useState<FacetPayload>(initialFacets);
  const [state, setState] = useState<FilterState>(initialState);
  const [searchMeta, setSearchMeta] = useState(initialSearchMeta || {});
  const [loading, setLoading] = useState(false);

  // Sidebar / mobile controls
  const [brandFilterQuery, setBrandFilterQuery] = useState("");
  const [showAllBrands, setShowAllBrands] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [mobileSortOpen, setMobileSortOpen] = useState(false);
  const [activeSheetTab, setActiveSheetTab] = useState<string>("brand");
  const [draftState, setDraftState] = useState<FilterState>(initialState);
  const [draftCount, setDraftCount] = useState<number | null>(null);

  useEffect(() => {
    if (!mobileFilterOpen) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const sp = buildSearchParams(draftState, { fixedCategoryNumber });
        sp.set("facets", "1");
        if (fixedCategoryNumber) sp.set("category", String(fixedCategoryNumber));
        const res = await fetch(`/api/search?${sp.toString()}`, { signal: ctrl.signal });
        if (res.ok) {
          const json = await res.json();
          if (typeof json.totalCount === "number") setDraftCount(json.totalCount);
        }
      } catch {
        // ignore abort
      }
    }, 120);
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [mobileFilterOpen, draftState, fixedCategoryNumber]);

  async function applyFilters(nextState: FilterState, pushHistory = true) {
    setState(nextState);
    setLoading(true);
    const urlSp = buildSearchParams(nextState, { fixedCategoryNumber });
    const qsStr = urlSp.toString();
    const targetUrl = qsStr ? `${basePath}?${qsStr}` : basePath;
    if (pushHistory && typeof window !== "undefined") {
      window.history.pushState(null, "", targetUrl);
    }

    const apiSp = new URLSearchParams(urlSp);
    apiSp.set("facets", "1");
    if (fixedCategoryNumber) apiSp.set("category", String(fixedCategoryNumber));

    try {
      const res = await fetch(`/api/search?${apiSp.toString()}`);
      const json = await res.json();
      if (res.ok) {
        setProducts(json.products || []);
        setTotal(json.totalCount || 0);
        if (json.facets) setFacets(json.facets);
        if (json.parsedQuery || json.didYouMean !== undefined) {
          setSearchMeta({
            matchedCategory: json.parsedQuery?.matchedCategory || null,
            suggestedChips: json.parsedQuery?.suggestedChips || [],
            didYouMean: json.didYouMean || null,
            relaxedProducts: json.relaxedProducts || [],
            popularCategories: json.popularCategories || [],
            searchEventId: searchMeta.searchEventId || null,
            correctionsApplied: json.parsedQuery?.correctionsApplied || [],
          });
        }
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const onPop = () => {
      const sp = new URLSearchParams(window.location.search);
      const restoredSpecs: Record<string, string | string[]> = {};
      for (const [k, v] of sp.entries()) {
        if (k.startsWith("f_") && v.trim()) {
          restoredSpecs[k.slice(2)] = v.includes(",") ? v.split(",") : v;
        }
      }
      const next: FilterState = {
        q: mode === "search" ? sp.get("q") || "" : "",
        category: sp.get("category") || "",
        brand: (sp.get("brand") || "").split(",").filter(Boolean),
        origin: (sp.get("origin") || "").split(",").filter(Boolean),
        minPrice: sp.get("min_price") || "",
        maxPrice: sp.get("max_price") || sp.get("budget") || "",
        inStock: sp.get("in_stock") === "1",
        specs: restoredSpecs,
        sort: sp.get("sort") || "relevance",
        page: Math.max(1, Number(sp.get("page") || 1) || 1),
      };
      void applyFilters(next, false);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basePath, fixedCategoryNumber, mode]);

  function toggleArrayOption(arr: string[], val: string): string[] {
    return arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val];
  }

  const activeChips = useMemo(() => {
    const list: { id: string; label: string; clear: () => void }[] = [];
    if (!fixedCategoryNumber && state.category) {
      const cName =
        facets.categories.find((c) => String(c.category_number) === state.category)?.name ||
        `Category ${state.category}`;
      list.push({
        id: "cat",
        label: `Category: ${cName}`,
        clear: () => void applyFilters({ ...state, category: "", page: 1 }),
      });
    }
    for (const bSlug of state.brand) {
      const bName = facets.brands.find((b) => b.slug === bSlug)?.name || bSlug;
      list.push({
        id: `brand-${bSlug}`,
        label: `Brand: ${bName}`,
        clear: () =>
          void applyFilters({ ...state, brand: state.brand.filter((x) => x !== bSlug), page: 1 }),
      });
    }
    if (state.inStock) {
      list.push({
        id: "stock",
        label: "In Stock Only",
        clear: () => void applyFilters({ ...state, inStock: false, page: 1 }),
      });
    }
    if (state.minPrice || state.maxPrice) {
      list.push({
        id: "price",
        label: `Price: ₹${state.minPrice || facets.priceBounds.min} – ₹${state.maxPrice || facets.priceBounds.max}`,
        clear: () => void applyFilters({ ...state, minPrice: "", maxPrice: "", page: 1 }),
      });
    }
    for (const orig of state.origin) {
      list.push({
        id: `orig-${orig}`,
        label: `Origin: ${orig}`,
        clear: () =>
          void applyFilters({ ...state, origin: state.origin.filter((x) => x !== orig), page: 1 }),
      });
    }
    for (const [key, val] of Object.entries(state.specs)) {
      const vals = Array.isArray(val) ? val : [val];
      for (const item of vals) {
        if (!item) continue;
        list.push({
          id: `spec-${key}-${item}`,
          label: `${key}: ${item}`,
          clear: () => {
            const copy = { ...state.specs };
            if (Array.isArray(copy[key])) {
              const rem = (copy[key] as string[]).filter((x) => x !== item);
              if (rem.length) copy[key] = rem;
              else delete copy[key];
            } else {
              delete copy[key];
            }
            void applyFilters({ ...state, specs: copy, page: 1 });
          },
        });
      }
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, facets, fixedCategoryNumber]);

  const clearAll = () => {
    void applyFilters({
      q: mode === "search" ? state.q : "",
      category: "",
      brand: [],
      origin: [],
      minPrice: "",
      maxPrice: "",
      inStock: false,
      specs: {},
      sort: "relevance",
      page: 1,
    });
  };

  function handleRecordClick(productId: string) {
    if (mode === "search" && searchMeta.searchEventId) {
      navigator.sendBeacon?.(
        "/api/search/events",
        new Blob(
          [JSON.stringify({ eventId: searchMeta.searchEventId, productId })],
          { type: "application/json" },
        ),
      );
    }
  }

  function renderFacetSections(
    curState: FilterState,
    onUpdate: (next: FilterState) => void,
    mobilePaneMode = false,
  ) {
    const visibleBrands = facets.brands.filter((b) =>
      b.name.toLowerCase().includes(brandFilterQuery.trim().toLowerCase()),
    );
    const shownBrands = showAllBrands ? visibleBrands : visibleBrands.slice(0, 10);

    const sections: { key: string; title: string; content: React.ReactNode }[] = [];

    if (!fixedCategoryNumber && facets.categories.length > 0) {
      sections.push({
        key: "category",
        title: "Category",
        content: (
          <div className="fc-list">
            {facets.categories.map((cat) => {
              const active = curState.category === String(cat.category_number);
              return (
                <label key={cat.category_number} className="fc-check">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() =>
                      onUpdate({
                        ...curState,
                        category: active ? "" : String(cat.category_number),
                        page: 1,
                      })
                    }
                  />
                  <span>{cat.name}</span>
                  <small>({cat.count})</small>
                </label>
              );
            })}
          </div>
        ),
      });
    }

    if (facets.brands.length > 0) {
      sections.push({
        key: "brand",
        title: "Brand",
        content: (
          <div>
            {facets.brands.length > 6 ? (
              <input
                type="search"
                className="fc-mini-search"
                placeholder="Search brand..."
                value={brandFilterQuery}
                onChange={(e) => setBrandFilterQuery(e.target.value)}
              />
            ) : null}
            <div className="fc-list">
              {shownBrands.map((b) => (
                <label key={b.slug} className="fc-check">
                  <input
                    type="checkbox"
                    checked={curState.brand.includes(b.slug)}
                    onChange={() =>
                      onUpdate({
                        ...curState,
                        brand: toggleArrayOption(curState.brand, b.slug),
                        page: 1,
                      })
                    }
                  />
                  <span>{b.name}</span>
                  <small>({b.count})</small>
                </label>
              ))}
            </div>
            {visibleBrands.length > 10 ? (
              <button
                type="button"
                className="fc-link-btn"
                onClick={() => setShowAllBrands((s) => !s)}
              >
                {showAllBrands ? "Show fewer brands" : `Show more (${visibleBrands.length - 10})`}
              </button>
            ) : null}
          </div>
        ),
      });
    }

    if (facets.priceBounds.max > 0) {
      const boundMax = Math.max(facets.priceBounds.max, facets.priceBounds.min + 1);
      sections.push({
        key: "price",
        title: "Price (₹)",
        content: (
          <div className="fc-range-wrap">
            <div className="fc-range-inputs">
              <input
                type="number"
                aria-label="Min price"
                min={0}
                placeholder={String(facets.priceBounds.min)}
                value={curState.minPrice}
                onChange={(e) =>
                  onUpdate({ ...curState, minPrice: e.target.value, page: 1 })
                }
              />
              <span>–</span>
              <input
                type="number"
                aria-label="Max price"
                min={0}
                placeholder={String(facets.priceBounds.max)}
                value={curState.maxPrice}
                onChange={(e) =>
                  onUpdate({ ...curState, maxPrice: e.target.value, page: 1 })
                }
              />
            </div>
            <input
              type="range"
              aria-label="Max price slider"
              min={facets.priceBounds.min}
              max={boundMax}
              value={Number(curState.maxPrice || boundMax)}
              onChange={(e) =>
                onUpdate({ ...curState, maxPrice: e.target.value, page: 1 })
              }
            />
          </div>
        ),
      });
    }

    if (facets.inStockCount > 0) {
      sections.push({
        key: "availability",
        title: "Availability",
        content: (
          <label className="fc-check">
            <input
              type="checkbox"
              checked={curState.inStock}
              onChange={(e) =>
                onUpdate({ ...curState, inStock: e.target.checked, page: 1 })
              }
            />
            <span>In stock only</span>
            <small>({facets.inStockCount})</small>
          </label>
        ),
      });
    }

    if (facets.origins.length > 0) {
      sections.push({
        key: "origin",
        title: "Country of Origin",
        content: (
          <div className="fc-list">
            {facets.origins.map((orig) => (
              <label key={orig.name} className="fc-check">
                <input
                  type="checkbox"
                  checked={curState.origin.includes(orig.name)}
                  onChange={() =>
                    onUpdate({
                      ...curState,
                      origin: toggleArrayOption(curState.origin, orig.name),
                      page: 1,
                    })
                  }
                />
                <span>{orig.name}</span>
                <small>({orig.count})</small>
              </label>
            ))}
          </div>
        ),
      });
    }

    for (const sf of facets.specs) {
      sections.push({
        key: `spec:${sf.name}`,
        title: sf.unit ? `${sf.name} (${sf.unit})` : sf.name,
        content:
          sf.type === "choice" ? (
            <div className="fc-list">
              {sf.options.map((opt) => {
                const rawVal = curState.specs[sf.name];
                const curArr = Array.isArray(rawVal) ? rawVal : rawVal ? [rawVal] : [];
                const active = curArr.includes(opt.value);
                return (
                  <label key={opt.value} className="fc-check">
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => {
                        const nextArr = toggleArrayOption(curArr, opt.value);
                        const copy = { ...curState.specs };
                        if (nextArr.length) copy[sf.name] = nextArr;
                        else delete copy[sf.name];
                        onUpdate({ ...curState, specs: copy, page: 1 });
                      }}
                    />
                    <span>{opt.value}</span>
                    <small>({opt.count})</small>
                  </label>
                );
              })}
            </div>
          ) : sf.type === "range" ? (
            <div className="fc-range-wrap">
              {(() => {
                const raw = typeof curState.specs[sf.name] === "string" ? String(curState.specs[sf.name]) : "";
                const [lo, hi] = raw.includes("-") ? raw.split("-") : [String(sf.min), String(sf.max)];
                return (
                  <>
                    <div className="fc-range-inputs">
                      <input
                        type="number"
                        step="any"
                        aria-label={`Min ${sf.name}`}
                        value={lo}
                        onChange={(e) => {
                          const copy = { ...curState.specs };
                          copy[sf.name] = `${e.target.value || sf.min}-${hi || sf.max}`;
                          onUpdate({ ...curState, specs: copy, page: 1 });
                        }}
                      />
                      <span>–</span>
                      <input
                        type="number"
                        step="any"
                        aria-label={`Max ${sf.name}`}
                        value={hi}
                        onChange={(e) => {
                          const copy = { ...curState.specs };
                          copy[sf.name] = `${lo || sf.min}-${e.target.value || sf.max}`;
                          onUpdate({ ...curState, specs: copy, page: 1 });
                        }}
                      />
                    </div>
                    <input
                      type="range"
                      aria-label={`Max ${sf.name} slider`}
                      min={sf.min}
                      max={Math.max(sf.max, sf.min + 1)}
                      value={Number(hi || sf.max)}
                      onChange={(e) => {
                        const copy = { ...curState.specs };
                        copy[sf.name] = `${lo || sf.min}-${e.target.value}`;
                        onUpdate({ ...curState, specs: copy, page: 1 });
                      }}
                    />
                  </>
                );
              })()}
            </div>
          ) : (
            <label className="fc-check">
              <input
                type="checkbox"
                checked={curState.specs[sf.name] === "true"}
                onChange={(e) => {
                  const copy = { ...curState.specs };
                  if (e.target.checked) copy[sf.name] = "true";
                  else delete copy[sf.name];
                  onUpdate({ ...curState, specs: copy, page: 1 });
                }}
              />
              <span>Yes</span>
              <small>({sf.count})</small>
            </label>
          ),
      });
    }

    if (mobilePaneMode) {
      const currentSection = sections.find((s) => s.key === activeSheetTab) || sections[0];
      return (
        <div className="fc-sheet-split">
          <div className="fc-sheet-left">
            {sections.map((s) => (
              <button
                key={s.key}
                type="button"
                className={currentSection?.key === s.key ? "is-active" : ""}
                onClick={() => setActiveSheetTab(s.key)}
              >
                {s.title}
              </button>
            ))}
          </div>
          <div className="fc-sheet-right">{currentSection?.content}</div>
        </div>
      );
    }

    return (
      <div className="fc-sidebar-inner">
        {sections.map((s) => (
          <details key={s.key} className="fc-section" open>
            <summary>{s.title}</summary>
            <div className="fc-section-body">{s.content}</div>
          </details>
        ))}
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / 24));
  function pageUrl(targetPage: number) {
    const sp = buildSearchParams({ ...state, page: targetPage }, { fixedCategoryNumber });
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  }

  return (
    <div className="fc-layout">
      {/* Desktop Left Sidebar */}
      <aside className="fc-sidebar" aria-label="Product filters">
        <div className="fc-sidebar-head">
          <strong>Filters</strong>
          {activeChips.length > 0 ? (
            <button type="button" className="fc-link-btn" onClick={clearAll}>
              Clear all
            </button>
          ) : null}
        </div>
        {renderFacetSections(state, (next) => void applyFilters(next))}
      </aside>

      {/* Main Column */}
      <div className="fc-main">
        {mode === "search" && searchMeta.correctionsApplied && searchMeta.correctionsApplied.length > 0 ? (
          <div className="fc-banner" role="status">
            Showing results for{" "}
            <strong>
              {searchMeta.correctionsApplied.map((c) => c.to).join(", ")}
            </strong>{" "}
            (corrected from {searchMeta.correctionsApplied.map((c) => c.from).join(", ")})
          </div>
        ) : null}

        {mode === "search" && searchMeta.didYouMean ? (
          <div className="fc-banner">
            Did you mean{" "}
            <Link href={`/search?q=${encodeURIComponent(searchMeta.didYouMean)}`}>
              <strong>{searchMeta.didYouMean}</strong>
            </Link>
            ?
          </div>
        ) : null}

        {mode === "search" && searchMeta.matchedCategory ? (
          <div className="fc-cat-callout">
            <span>Matching category:</span>{" "}
            <Link href={searchMeta.matchedCategory.href}>
              <strong>{searchMeta.matchedCategory.name}</strong> →
            </Link>
          </div>
        ) : null}

        {mode === "search" && searchMeta.suggestedChips && searchMeta.suggestedChips.length > 0 ? (
          <div className="fc-chips-row" aria-label="Suggested quick filters">
            <span className="fc-chips-label">Suggested filters:</span>
            {searchMeta.suggestedChips.map((chip) => (
              <button
                key={`${chip.key}-${chip.value}`}
                type="button"
                className="fc-suggest-chip"
                onClick={() => {
                  if (chip.key === "brand") {
                    void applyFilters({ ...state, brand: [chip.value], page: 1 });
                  } else if (chip.key === "category") {
                    void applyFilters({ ...state, category: chip.value, page: 1 });
                  } else if (chip.key.startsWith("f_")) {
                    const specName = chip.key.slice(2);
                    void applyFilters({
                      ...state,
                      specs: { ...state.specs, [specName]: chip.value },
                      page: 1,
                    });
                  }
                }}
              >
                + {chip.label}
              </button>
            ))}
          </div>
        ) : null}

        {/* Sort & Result Header */}
        <div className="fc-toolbar">
          <div className="fc-count">
            <strong>{total}</strong> product{total === 1 ? "" : "s"}
            {mode === "search" ? (
              <>
                {" · "}
                <Link href="/how-we-rank-search-results" className="fc-rank-link">
                  How we rank search results
                </Link>
              </>
            ) : null}
          </div>
          <label className="fc-sort-desktop">
            <span>Sort:</span>
            <select
              aria-label="Sort results"
              value={state.sort}
              onChange={(e) => void applyFilters({ ...state, sort: e.target.value, page: 1 })}
            >
              <option value="relevance">Relevance</option>
              <option value="newest">Newest</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </label>
        </div>

        {/* Active removable filter chips */}
        {activeChips.length > 0 ? (
          <div className="fc-active-chips" aria-label="Active filters">
            {activeChips.map((chip) => (
              <button key={chip.id} type="button" className="fc-chip" onClick={chip.clear}>
                <span>{chip.label}</span>
                <X size={13} aria-hidden="true" />
              </button>
            ))}
            <button type="button" className="fc-link-btn" onClick={clearAll}>
              Clear all
            </button>
          </div>
        ) : null}

        {/* Results or Skeleton or Relaxed Fallback */}
        {loading ? (
          <div className="shelf marketcards" aria-busy="true">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="fc-skeleton-card">
                <div className="fc-skel-img" />
                <div className="fc-skel-line" style={{ width: "80%" }} />
                <div className="fc-skel-line" style={{ width: "45%" }} />
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="parcel empty-state">
            <h2 style={{ marginTop: 0 }}>No exact matches found</h2>
            <p>
              {activeChips.length > 0
                ? "Try removing one or more filters to see more products."
                : "Try fewer words or check spelling."}
            </p>
            {activeChips.length > 0 ? (
              <button type="button" className="secondary" onClick={clearAll}>
                Clear all filters
              </button>
            ) : null}

            {searchMeta.relaxedProducts && searchMeta.relaxedProducts.length > 0 ? (
              <div style={{ marginTop: 22 }}>
                <h3>Related results (relaxed search)</h3>
                <div className="shelf marketcards">
                  {searchMeta.relaxedProducts.map((prod) => (
                    <article key={prod.id}>
                      <Link
                        href={prod.href}
                        className="product-card-link"
                        onClick={() => handleRecordClick(prod.id)}
                      >
                        <div className="product-art">
                          {prod.cover ? (
                            <img src={prod.cover.src} srcSet={prod.cover.srcSet} alt={prod.cover.alt} loading="lazy" />
                          ) : null}
                        </div>
                        <p className="eyebrow">{prod.brand || (prod.in_stock ? "In stock" : "Out of stock")}</p>
                        <h2>{prod.name}</h2>
                        <b>{prod.price_paise > 0 ? `${formatINR(prod.price_paise)} delivered` : "See product"}</b>
                      </Link>
                    </article>
                  ))}
                </div>
              </div>
            ) : null}

            {searchMeta.popularCategories && searchMeta.popularCategories.length > 0 ? (
              <div style={{ marginTop: 18 }}>
                <strong>Popular categories:</strong>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                  {searchMeta.popularCategories.map((c) => (
                    <Link key={c.href} href={c.href} className="secondary" style={{ textDecoration: "none" }}>
                      {c.name}
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <section className="shelf marketcards">
            {products.map((prod) => (
              <article key={prod.id}>
                <Link
                  href={prod.href}
                  className="product-card-link"
                  onClick={() => handleRecordClick(prod.id)}
                >
                  <div className="product-art">
                    {prod.cover ? (
                      <img
                        src={prod.cover.src}
                        srcSet={prod.cover.srcSet}
                        sizes="(max-width: 760px) 46vw, 22vw"
                        alt={prod.cover.alt}
                        loading="lazy"
                        decoding="async"
                      />
                    ) : null}
                  </div>
                  <p className="eyebrow">
                    {prod.brand ? `${prod.brand} · ` : ""}
                    {prod.in_stock ? "In stock" : "Out of stock"}
                  </p>
                  <h2>{prod.name}</h2>
                  {prod.key_specs && prod.key_specs.length > 0 ? (
                    <div className="fc-card-specs">
                      {prod.key_specs.slice(0, 3).map((ks) => (
                        <span key={ks.label}>{ks.value}</span>
                      ))}
                    </div>
                  ) : null}
                  <div className="fc-card-price">
                    <b>
                      {prod.price_paise > 0
                        ? `${formatINR(prod.price_paise)} delivered`
                        : "See product"}
                    </b>
                    {prod.discount_percent && prod.discount_percent > 0 && prod.prior_price_paise ? (
                      <small className="fc-card-prior">
                        Prior: <s>{formatINR(prod.prior_price_paise)}</s> ({prod.discount_percent}% off)
                      </small>
                    ) : null}
                  </div>
                </Link>
              </article>
            ))}
          </section>
        )}

        {/* Real URL Pagination */}
        {totalPages > 1 ? (
          <nav className="pager" aria-label="Pagination" style={{ display: "flex", gap: 10, marginTop: 22 }}>
            {state.page > 1 ? (
              <Link
                href={pageUrl(state.page - 1)}
                className="secondary"
                onClick={(e) => {
                  e.preventDefault();
                  void applyFilters({ ...state, page: state.page - 1 });
                }}
              >
                Previous
              </Link>
            ) : null}
            <span style={{ alignSelf: "center", fontSize: 14 }}>
              Page {state.page} of {totalPages}
            </span>
            {state.page < totalPages ? (
              <Link
                href={pageUrl(state.page + 1)}
                className="secondary"
                onClick={(e) => {
                  e.preventDefault();
                  void applyFilters({ ...state, page: state.page + 1 });
                }}
              >
                Next
              </Link>
            ) : null}
          </nav>
        ) : null}
      </div>

      {/* Mobile Sticky Sort & Filter Bar */}
      <div className="fc-mobile-sticky-bar">
        <button type="button" onClick={() => setMobileSortOpen(true)}>
          <ArrowUpDown size={16} aria-hidden="true" />
          <span>Sort</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setDraftState(state);
            setMobileFilterOpen(true);
          }}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
          <span>Filter{activeChips.length > 0 ? ` (${activeChips.length})` : ""}</span>
        </button>
      </div>

      {/* Mobile Sort Sheet */}
      {mobileSortOpen ? (
        <div className="fc-modal-backdrop" role="dialog" aria-modal="true" aria-label="Sort products">
          <div className="fc-sort-sheet">
            <div className="fc-sheet-head">
              <strong>Sort by</strong>
              <button type="button" onClick={() => setMobileSortOpen(false)} aria-label="Close sort">
                <X size={18} />
              </button>
            </div>
            {[
              { id: "relevance", label: "Relevance" },
              { id: "newest", label: "Newest" },
              { id: "price-asc", label: "Price: Low to High" },
              { id: "price-desc", label: "Price: High to Low" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`fc-sort-opt ${state.sort === opt.id ? "is-active" : ""}`}
                onClick={() => {
                  setMobileSortOpen(false);
                  void applyFilters({ ...state, sort: opt.id, page: 1 });
                }}
              >
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Mobile Flipkart-Style Full-Screen Filter Sheet */}
      {mobileFilterOpen ? (
        <div className="fc-fullscreen-sheet" role="dialog" aria-modal="true" aria-label="Filter products">
          <div className="fc-sheet-head">
            <strong>Filters</strong>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <button
                type="button"
                className="fc-link-btn"
                onClick={() =>
                  setDraftState({
                    q: mode === "search" ? state.q : "",
                    category: "",
                    brand: [],
                    origin: [],
                    minPrice: "",
                    maxPrice: "",
                    inStock: false,
                    specs: {},
                    sort: state.sort,
                    page: 1,
                  })
                }
              >
                Clear all
              </button>
              <button type="button" onClick={() => setMobileFilterOpen(false)} aria-label="Close filters">
                <X size={20} />
              </button>
            </div>
          </div>
          {renderFacetSections(draftState, setDraftState, true)}
          <div className="fc-sheet-foot">
            <button
              type="button"
              className="buy"
              style={{ width: "100%", justifyContent: "center" }}
              onClick={() => {
                setMobileFilterOpen(false);
                void applyFilters({ ...draftState, page: 1 });
              }}
            >
              Apply filters ({draftCount ?? total} results)
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
