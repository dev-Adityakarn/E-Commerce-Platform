"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Clock, Search as SearchIcon, TrendingUp, X } from "lucide-react";

const RECENT_STORAGE_KEY = "folio-recent-searches";

type SuggestProduct = {
  id: string;
  name: string;
  brand: string;
  price_paise: number;
  thumbnail: string;
  href: string;
};

type SuggestCategory = {
  id: string;
  name: string;
  href: string;
};

type SuggestBrand = {
  id: string;
  name: string;
  href: string;
};

type AutocompletePayload = {
  queries: string[];
  categories: SuggestCategory[];
  brands: SuggestBrand[];
  products: SuggestProduct[];
  popularSearches: string[];
};

type FlatOption = {
  key: string;
  href: string;
  saveQuery?: string;
};

function normalizeQuery(input: string): string {
  return input.trim().slice(0, 100).replace(/\s+/g, " ");
}

function readRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed)
      ? parsed.filter((x) => typeof x === "string" && x.trim()).slice(0, 6)
      : [];
  } catch {
    return [];
  }
}

function writeRecentSearch(term: string) {
  const clean = normalizeQuery(term);
  if (clean.length < 2) return;
  try {
    const prev = readRecentSearches().filter((x) => x.toLowerCase() !== clean.toLowerCase());
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify([clean, ...prev].slice(0, 6)));
  } catch {
    // Ignore storage errors
  }
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const tokens = normalizeQuery(query)
    .toLowerCase()
    .split(/[\s-]+/)
    .filter((t) => t.length >= 2);
  if (!tokens.length) return <>{text}</>;
  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(${escaped.join("|")})`, "ig");
  const parts = text.split(re);
  return (
    <>
      {parts.map((part, idx) =>
        tokens.includes(part.toLowerCase()) ? (
          <mark key={idx} className="search-hl">
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        ),
      )}
    </>
  );
}

function formatINR(paise: number) {
  if (!paise) return "";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);
}

export function SearchForm({
  query = "",
}: {
  home?: boolean;
  query?: string;
}) {
  const router = useRouter();
  const [prevQuery, setPrevQuery] = useState(query);
  const [value, setValue] = useState(query);
  const [data, setData] = useState<AutocompletePayload>({
    queries: [],
    categories: [],
    brands: [],
    products: [],
    popularSearches: [],
  });
  const [recent, setRecent] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [mobileFullscreen, setMobileFullscreen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  if (query !== prevQuery) {
    setPrevQuery(query);
    setValue(query);
  }

  useEffect(() => {
    if (!open && !mobileFullscreen) return;
    const clean = normalizeQuery(value);
    const ctrl = new AbortController();
    const delay = clean.length >= 2 ? 150 : 60;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/search?mode=autocomplete&q=${encodeURIComponent(clean)}`,
          { signal: ctrl.signal },
        );
        if (res.ok) {
          const json = await res.json();
          setData({
            queries: Array.isArray(json.queries) ? json.queries : [],
            categories: Array.isArray(json.categories) ? json.categories : [],
            brands: Array.isArray(json.brands) ? json.brands : [],
            products: Array.isArray(json.products) ? json.products : [],
            popularSearches: Array.isArray(json.popularSearches) ? json.popularSearches : [],
          });
        }
      } catch {
        // Ignore aborts
      }
    }, delay);

    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [value, open, mobileFullscreen]);

  const cleanVal = normalizeQuery(value);
  const isEmptyState = cleanVal.length < 2;

  const flatOptions: FlatOption[] = useMemo(() => {
    if (isEmptyState) {
      const rec = recent.map((term, i) => ({
        key: `rec-${i}`,
        href: `/search?q=${encodeURIComponent(term)}`,
        saveQuery: term,
      }));
      const pop = data.popularSearches.map((term, i) => ({
        key: `pop-${i}`,
        href: `/search?q=${encodeURIComponent(term)}`,
        saveQuery: term,
      }));
      return [...rec, ...pop];
    }
    return [
      ...data.queries.map((qText, i) => ({
        key: `q-${i}`,
        href: `/search?q=${encodeURIComponent(qText)}`,
        saveQuery: qText,
      })),
      ...data.categories.map((c) => ({ key: `cat-${c.id}`, href: c.href })),
      ...data.brands.map((b) => ({
        key: `brand-${b.id}`,
        href: b.href,
        saveQuery: b.name,
      })),
      ...data.products.map((p) => ({ key: `prod-${p.id}`, href: p.href })),
    ];
  }, [isEmptyState, recent, data]);

  const hasDropdownContent = isEmptyState
    ? recent.length > 0 || data.popularSearches.length > 0
    : flatOptions.length > 0;

  const showSuggestions = open && hasDropdownContent;

  function navigateOption(opt: FlatOption) {
    if (opt.saveQuery) {
      writeRecentSearch(opt.saveQuery);
      setRecent(readRecentSearches());
    }
    setOpen(false);
    setMobileFullscreen(false);
    setActiveIndex(-1);
    router.push(opt.href);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOpen(false);
    setMobileFullscreen(false);
    setActiveIndex(-1);
    const cleanQ = normalizeQuery(value);
    if (cleanQ) {
      writeRecentSearch(cleanQ);
      setRecent(readRecentSearches());
    }
    router.push(cleanQ ? `/search?q=${encodeURIComponent(cleanQ)}` : "/search");
  }

  function handleClear() {
    setValue("");
    setActiveIndex(-1);
    inputRef.current?.focus();
    mobileInputRef.current?.focus();
  }

  function clearRecent() {
    try {
      localStorage.removeItem(RECENT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setRecent([]);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      setOpen(false);
      setMobileFullscreen(false);
      setActiveIndex(-1);
      return;
    }
    if (!showSuggestions || !flatOptions.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatOptions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? flatOptions.length - 1 : prev - 1));
    } else if (e.key === "Enter" && activeIndex >= 0 && flatOptions[activeIndex]) {
      e.preventDefault();
      navigateOption(flatOptions[activeIndex]);
    }
  }

  function renderPanelBody() {
    let cursor = -1;
    const nextIdx = () => {
      cursor += 1;
      return cursor;
    };

    if (isEmptyState) {
      return (
        <div className="topsearch-panel-inner">
          {recent.length > 0 ? (
            <div className="topsearch-group">
              <div className="topsearch-group-head">
                <span>Recent searches</span>
                <button
                  type="button"
                  className="topsearch-link-btn"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    clearRecent();
                  }}
                >
                  Clear
                </button>
              </div>
              {recent.map((term) => {
                const idx = nextIdx();
                return (
                  <div
                    key={`rec-${term}`}
                    id={`${listboxId}-${idx}`}
                    role="option"
                    aria-selected={idx === activeIndex}
                    className={`topsearch-row ${idx === activeIndex ? "is-active" : ""}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      navigateOption(flatOptions[idx]);
                    }}
                  >
                    <Clock size={15} aria-hidden="true" />
                    <span className="topsearch-row-title">{term}</span>
                  </div>
                );
              })}
            </div>
          ) : null}

          {data.popularSearches.length > 0 ? (
            <div className="topsearch-group">
              <div className="topsearch-group-head">
                <span>Popular searches</span>
              </div>
              {data.popularSearches.map((term) => {
                const idx = nextIdx();
                return (
                  <div
                    key={`pop-${term}`}
                    id={`${listboxId}-${idx}`}
                    role="option"
                    aria-selected={idx === activeIndex}
                    className={`topsearch-row ${idx === activeIndex ? "is-active" : ""}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      navigateOption(flatOptions[idx]);
                    }}
                  >
                    <TrendingUp size={15} aria-hidden="true" />
                    <span className="topsearch-row-title">{term}</span>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      );
    }

    return (
      <div className="topsearch-panel-inner">
        {data.queries.length > 0 ? (
          <div className="topsearch-group">
            <div className="topsearch-group-head">Suggested searches</div>
            {data.queries.map((qText) => {
              const idx = nextIdx();
              return (
                <div
                  key={`q-${qText}`}
                  id={`${listboxId}-${idx}`}
                  role="option"
                  aria-selected={idx === activeIndex}
                  className={`topsearch-row ${idx === activeIndex ? "is-active" : ""}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    navigateOption(flatOptions[idx]);
                  }}
                >
                  <SearchIcon size={15} aria-hidden="true" />
                  <span className="topsearch-row-title">
                    <HighlightMatch text={qText} query={cleanVal} />
                  </span>
                </div>
              );
            })}
          </div>
        ) : null}

        {data.categories.length > 0 ? (
          <div className="topsearch-group">
            <div className="topsearch-group-head">Categories</div>
            {data.categories.map((cat) => {
              const idx = nextIdx();
              return (
                <div
                  key={cat.id}
                  id={`${listboxId}-${idx}`}
                  role="option"
                  aria-selected={idx === activeIndex}
                  className={`topsearch-row ${idx === activeIndex ? "is-active" : ""}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    navigateOption(flatOptions[idx]);
                  }}
                >
                  <span className="topsearch-row-title">
                    <HighlightMatch text={cat.name} query={cleanVal} />
                  </span>
                  <span className="topsearch-row-meta">Category</span>
                </div>
              );
            })}
          </div>
        ) : null}

        {data.brands.length > 0 ? (
          <div className="topsearch-group">
            <div className="topsearch-group-head">Brands</div>
            {data.brands.map((brand) => {
              const idx = nextIdx();
              return (
                <div
                  key={brand.id}
                  id={`${listboxId}-${idx}`}
                  role="option"
                  aria-selected={idx === activeIndex}
                  className={`topsearch-row ${idx === activeIndex ? "is-active" : ""}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    navigateOption(flatOptions[idx]);
                  }}
                >
                  <span className="topsearch-row-title">
                    <HighlightMatch text={brand.name} query={cleanVal} />
                  </span>
                  <span className="topsearch-row-meta">Brand</span>
                </div>
              );
            })}
          </div>
        ) : null}

        {data.products.length > 0 ? (
          <div className="topsearch-group">
            <div className="topsearch-group-head">Products</div>
            {data.products.map((prod) => {
              const idx = nextIdx();
              return (
                <div
                  key={prod.id}
                  id={`${listboxId}-${idx}`}
                  role="option"
                  aria-selected={idx === activeIndex}
                  className={`topsearch-row topsearch-prod-row ${idx === activeIndex ? "is-active" : ""}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    navigateOption(flatOptions[idx]);
                  }}
                >
                  <img
                    src={prod.thumbnail}
                    alt=""
                    width={36}
                    height={36}
                    className="topsearch-thumb"
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="topsearch-row-title">
                      <HighlightMatch text={prod.name} query={cleanVal} />
                    </div>
                    {prod.brand ? (
                      <div className="topsearch-row-meta">{prod.brand}</div>
                    ) : null}
                  </div>
                  {prod.price_paise > 0 ? (
                    <strong className="topsearch-row-price">{formatINR(prod.price_paise)}</strong>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <>
      <form
        id="catalog-search"
        className="topsearch"
        action="/search"
        role="search"
        noValidate
        onSubmit={handleSubmit}
      >
        <input
          ref={inputRef}
          role="combobox"
          aria-label="Search catalog"
          aria-autocomplete="list"
          aria-controls={showSuggestions ? listboxId : undefined}
          aria-expanded={showSuggestions}
          aria-activedescendant={
            showSuggestions && activeIndex >= 0 ? `${listboxId}-${activeIndex}` : undefined
          }
          maxLength={100}
          value={value}
          onChange={(e) => {
            setValue(e.target.value.slice(0, 100));
            setActiveIndex(-1);
            setOpen(true);
          }}
          onFocus={() => {
            setRecent(readRecentSearches());
            if (typeof window !== "undefined" && window.innerWidth <= 760) {
              setMobileFullscreen(true);
              setOpen(true);
              setTimeout(() => mobileInputRef.current?.focus(), 40);
            } else {
              setOpen(true);
            }
          }}
          onBlur={() => {
            setTimeout(() => {
              if (!mobileFullscreen) {
                setOpen(false);
                setActiveIndex(-1);
              }
            }, 150);
          }}
          onKeyDown={handleKeyDown}
          name="q"
          placeholder="Search for products, brands and more"
          autoComplete="off"
        />
        {value.length > 0 && (
          <button
            type="button"
            className="topsearch-clear"
            aria-label="Clear query"
            title="Clear query"
            onClick={handleClear}
          >
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
        <button type="submit" aria-label="Search" title="Search">
          <SearchIcon size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>

        {showSuggestions && !mobileFullscreen ? (
          <div
            id={listboxId}
            className="topsearch-suggestions"
            role="listbox"
            aria-label="Search suggestions"
          >
            {renderPanelBody()}
          </div>
        ) : null}
      </form>

      {mobileFullscreen ? (
        <div
          className="topsearch-mobile-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Search products"
        >
          <form className="topsearch-mobile-bar" onSubmit={handleSubmit}>
            <button
              type="button"
              className="topsearch-mobile-back"
              aria-label="Close search"
              onClick={() => {
                setMobileFullscreen(false);
                setOpen(false);
              }}
            >
              <ArrowLeft size={20} />
            </button>
            <input
              ref={mobileInputRef}
              maxLength={100}
              value={value}
              onChange={(e) => {
                setValue(e.target.value.slice(0, 100));
                setActiveIndex(-1);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Search for products, brands and more"
              autoComplete="off"
            />
            {value.length > 0 ? (
              <button
                type="button"
                className="topsearch-mobile-back"
                aria-label="Clear query"
                onClick={handleClear}
              >
                <X size={18} />
              </button>
            ) : null}
            <button type="submit" className="topsearch-mobile-go" aria-label="Search">
              <SearchIcon size={18} />
            </button>
          </form>
          <div className="topsearch-mobile-body" role="listbox">
            {renderPanelBody()}
          </div>
        </div>
      ) : null}
    </>
  );
}
