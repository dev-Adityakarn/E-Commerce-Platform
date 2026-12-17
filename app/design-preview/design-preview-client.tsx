"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  BadgeIndianRupee,
  Battery,
  BatteryCharging,
  BookOpen,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Cpu,
  FileCheck2,
  Folder,
  Home,
  Lamp,
  LampDesk,
  Layers,
  LayoutGrid,
  Lightbulb,
  MapPin,
  Minus,
  Package,
  Pause,
  PenTool,
  Play,
  Plug,
  PlugZap,
  Plus,
  Search,
  Server,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Sun,
  User,
  Utensils,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import {
  PLANNED_MISSING_FOOTER_PAGES,
  PREVIEW_BRANDS,
  PREVIEW_PRODUCTS,
  PREVIEW_PROMO_CARDS,
  PREVIEW_TRUST_ITEMS,
  VERIFIED_FOOTER_COLUMNS,
  type PreviewProduct,
} from "./preview-data";

export type PreviewStripItem = {
  id: string;
  label: string;
  icon: string;
  href: string;
  slug: string;
};

export type PreviewCategoryGroup = {
  id: string;
  name: string;
  categories: {
    id: string;
    name: string;
    href: string;
    icon: string | null;
    subcategories: { id: string; name: string; href: string }[];
  }[];
};

export type PreviewBannerSlide = {
  id: string;
  slide_type: "big" | "pair";
  alt_text: string;
  desktopSrc: string;
  mobileSrc: string;
  right_alt_text?: string;
  rightSrc?: string;
  sponsored?: boolean;
  right_sponsored?: boolean;
};

function formatINR(paise: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100);
}

function StrokeIcon({ name, size = 20 }: { name?: string | null; size?: number }) {
  const props = { size, strokeWidth: 1.75, "aria-hidden": true as const };
  switch (name) {
    case "ShoppingBag":
      return <ShoppingBag {...props} />;
    case "Battery":
      return <Battery {...props} />;
    case "BatteryCharging":
      return <BatteryCharging {...props} />;
    case "Cpu":
      return <Cpu {...props} />;
    case "Layers":
      return <Layers {...props} />;
    case "Activity":
      return <Activity {...props} />;
    case "Plug":
      return <Plug {...props} />;
    case "PlugZap":
      return <PlugZap {...props} />;
    case "Zap":
      return <Zap {...props} />;
    case "Sun":
      return <Sun {...props} />;
    case "Server":
      return <Server {...props} />;
    case "Utensils":
      return <Utensils {...props} />;
    case "Lightbulb":
      return <Lightbulb {...props} />;
    case "Wrench":
      return <Wrench {...props} />;
    case "Coffee":
      return <Coffee {...props} />;
    case "BookOpen":
      return <BookOpen {...props} />;
    case "LampDesk":
      return <LampDesk {...props} />;
    case "Lamp":
      return <Lamp {...props} />;
    case "Briefcase":
      return <Briefcase {...props} />;
    case "PenTool":
      return <PenTool {...props} />;
    case "LayoutGrid":
      return <LayoutGrid {...props} />;
    case "Package":
      return <Package {...props} />;
    case "FileCheck2":
      return <FileCheck2 {...props} />;
    case "BadgeIndianRupee":
      return <BadgeIndianRupee {...props} />;
    case "Building2":
      return <Building2 {...props} />;
    case "ShieldCheck":
      return <ShieldCheck {...props} />;
    default:
      return <Folder {...props} />;
  }
}

function PreviewProductCard({
  product,
  qty,
  onSetQty,
  onOpenOptions,
}: {
  product: PreviewProduct;
  qty: number;
  onSetQty: (id: string, nextQty: number) => void;
  onOpenOptions: (p: PreviewProduct) => void;
}) {
  const moq = Math.max(1, product.moq || 1);
  const canIncrement = qty < product.stockQty;

  return (
    <article className="dp-card" aria-label={product.title}>
      <div className="dp-card-media-wrap">
        <a
          href={`#${product.id}`}
          onClick={(e) => e.preventDefault()}
          className="dp-card-img-link"
          tabIndex={-1}
        >
          {product.image ? (
            <img src={product.image} alt={product.title} loading="lazy" decoding="async" />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
              <StrokeIcon name={product.iconFallback || "Package"} size={36} />
            </div>
          )}
        </a>
      </div>

      {/* Dedicated Action Row cleanly below 1:1 photo (Row 1 = control right-aligned at uniform Y; Row 2 = reserved options line cleanly below control) */}
      <div className="dp-card-action-bar">
        <div className="dp-action-right">
          {!product.inStock ? (
            <span className="dp-oos-pill">Out of stock</span>
          ) : product.optionCount && product.optionCount > 1 && qty === 0 ? (
            <button
              type="button"
              className="dp-add-pill"
              aria-label={`Select option for ${product.title}`}
              onClick={() => onOpenOptions(product)}
            >
              ADD
            </button>
          ) : qty > 0 ? (
            <div className="dp-stepper" role="group" aria-label={`Quantity for ${product.title}`}>
              <button
                type="button"
                className="dp-stepper-btn"
                aria-label={`Decrease ${product.title} quantity`}
                onClick={() => onSetQty(product.id, qty <= moq ? 0 : qty - 1)}
              >
                <Minus size={14} strokeWidth={2} aria-hidden="true" />
              </button>
              <span className="dp-stepper-val" aria-live="polite">
                {qty}
              </span>
              <button
                type="button"
                className="dp-stepper-btn"
                aria-label={`Increase ${product.title} quantity`}
                disabled={!canIncrement}
                onClick={() => onSetQty(product.id, qty + 1)}
              >
                <Plus size={14} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="dp-add-pill"
              aria-label={`Add ${product.title} to cart`}
              onClick={() => onSetQty(product.id, moq)}
            >
              ADD
            </button>
          )}
        </div>

        <div className="dp-options-slot">
          {product.inStock && product.optionCount && product.optionCount > 1 ? (
            <span className="dp-options-sub">{product.optionCount} options</span>
          ) : null}
        </div>
      </div>

      <div className="dp-card-body">
        <div className="dp-card-brand">{product.brand}</div>
        <a
          href={`#${product.id}`}
          onClick={(e) => e.preventDefault()}
          className="dp-card-title-link"
        >
          <h3 className="dp-card-title">{product.title}</h3>
        </a>
        <div className="dp-card-specs" title={product.specLine}>
          {product.specLine}
        </div>

        <div className="dp-price-row">
          <span className="dp-price-now">{formatINR(product.pricePaise)}</span>
          {product.mrpPaise && product.mrpPaise > product.pricePaise ? (
            <span className="dp-price-mrp">{formatINR(product.mrpPaise)}</span>
          ) : null}
          {product.discountPercent && product.priorPricePaise ? (
            <span
              className="dp-price-save"
              title={`Prior 30-day lowest selling price: ${formatINR(product.priorPricePaise)}`}
            >
              {product.discountPercent}% off
            </span>
          ) : null}
        </div>

        {(product.bulkHint || moq > 1) ? (
          <div className="dp-card-extra">
            {product.bulkHint ? (
              <div className="dp-card-meta-line is-bulk">{product.bulkHint}</div>
            ) : null}
            {moq > 1 ? (
              <div className="dp-card-meta-line">Min. order {moq} pcs</div>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

function ProductRail({
  id,
  title,
  seeAllHref,
  products,
  cartMap,
  onSetQty,
  onOpenOptions,
}: {
  id: string;
  title: string;
  seeAllHref: string;
  products: PreviewProduct[];
  cartMap: Record<string, number>;
  onSetQty: (id: string, qty: number) => void;
  onOpenOptions: (p: PreviewProduct) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);

  const sortedProducts = useMemo(
    () => [...products].sort((a, b) => Number(b.inStock) - Number(a.inStock)),
    [products],
  );

  function scrollRail(dir: -1 | 1) {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(280, el.clientWidth * 0.72), behavior: "smooth" });
  }

  return (
    <section id={id} className="dp-section" aria-labelledby={`${id}-heading`}>
      <div className="dp-section-head">
        <h2 id={`${id}-heading`} className="dp-section-title">
          {title}
        </h2>
        <a
          href={seeAllHref}
          onClick={(e) => e.preventDefault()}
          className="dp-see-all"
        >
          <span>See all</span>
          <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
        </a>
      </div>

      <div className="dp-rail-outer">
        <button
          type="button"
          className="dp-rail-arrow prev"
          aria-label={`Scroll ${title} left`}
          onClick={() => scrollRail(-1)}
        >
          <span className="dp-carousel-arrow-circle">
            <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
          </span>
        </button>

        <div ref={trackRef} className="dp-rail-track">
          {sortedProducts.map((p) => (
            <div key={p.id} className="dp-rail-slot">
              <PreviewProductCard
                product={p}
                qty={cartMap[p.id] || 0}
                onSetQty={onSetQty}
                onOpenOptions={onOpenOptions}
              />
            </div>
          ))}
        </div>

        <button
          type="button"
          className="dp-rail-arrow next"
          aria-label={`Scroll ${title} right`}
          onClick={() => scrollRail(1)}
        >
          <span className="dp-carousel-arrow-circle">
            <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
          </span>
        </button>
      </div>
    </section>
  );
}

function PreviewCarousel({
  slides,
  slideIdx,
  setSlideIdx,
  paused,
  setPaused,
}: {
  slides: PreviewBannerSlide[];
  slideIdx: number;
  setSlideIdx: React.Dispatch<React.SetStateAction<number>>;
  paused: boolean;
  setPaused: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const desktopTrackRef = useRef<HTMLDivElement>(null);
  const mobileTrackRef = useRef<HTMLDivElement>(null);
  const count = slides.length;

  const scrollToSlide = useCallback((idx: number) => {
    const desktopTrack = desktopTrackRef.current;
    if (desktopTrack && desktopTrack.children[idx]) {
      const target = desktopTrack.children[idx] as HTMLElement;
      desktopTrack.scrollTo({ left: target.offsetLeft, behavior: "smooth" });
    }
    const mobileTrack = mobileTrackRef.current;
    if (mobileTrack && mobileTrack.children[idx]) {
      const mTarget = mobileTrack.children[idx] as HTMLElement;
      mobileTrack.scrollTo({ left: mTarget.offsetLeft, behavior: "smooth" });
    }
  }, []);

  useEffect(() => {
    if (count <= 1 || paused) return;
    const t = setInterval(() => {
      setSlideIdx((prev) => {
        const next = (prev + 1) % count;
        scrollToSlide(next);
        return next;
      });
    }, 5000);
    return () => clearInterval(t);
  }, [count, paused, scrollToSlide, setSlideIdx]);

  const phoneSlides = useMemo(
    () =>
      slides.flatMap((s) =>
        s.slide_type === "pair" && s.rightSrc
          ? [
              {
                key: `${s.id}-left`,
                src: s.mobileSrc || s.desktopSrc,
                alt: s.alt_text,
                sponsored: s.sponsored,
              },
              {
                key: `${s.id}-right`,
                src: s.rightSrc,
                alt: s.right_alt_text || s.alt_text,
                sponsored: s.right_sponsored,
              },
            ]
          : [
              {
                key: s.id,
                src: s.mobileSrc || s.desktopSrc,
                alt: s.alt_text,
                sponsored: s.sponsored,
              },
            ],
      ),
    [slides],
  );

  return (
    <section className="dp-section dp-carousel-section" aria-label="Featured promotions carousel">
      <div className="dp-carousel-wrap">
        {/* Desktop & Tablet (>=760px) 5:1 track */}
        <div ref={desktopTrackRef} className="dp-carousel-track dp-carousel-desktop-only">
          {slides.map((s) =>
            s.slide_type === "pair" && s.rightSrc ? (
              <div key={s.id} className="dp-banner-slide">
                <div className="dp-banner-pair-grid">
                  <div className="dp-banner-pair-half">
                    <img src={s.desktopSrc} alt={s.alt_text} />
                    {s.sponsored ? <span className="dp-sponsored-tag">Sponsored</span> : null}
                  </div>
                  <div className="dp-banner-pair-half">
                    <img src={s.rightSrc} alt={s.right_alt_text || s.alt_text} />
                    {s.right_sponsored ? <span className="dp-sponsored-tag">Sponsored</span> : null}
                  </div>
                </div>
              </div>
            ) : (
              <div key={s.id} className="dp-banner-slide">
                <img src={s.desktopSrc} alt={s.alt_text} />
                {s.sponsored ? <span className="dp-sponsored-tag">Sponsored</span> : null}
              </div>
            ),
          )}
        </div>

        {/* Phone (<760px) 2.5:1 peek track with split pairs */}
        <div ref={mobileTrackRef} className="dp-carousel-track dp-carousel-mobile-only">
          {phoneSlides.map((mSlide) => (
            <div key={mSlide.key} className="dp-banner-slide">
              <img src={mSlide.src} alt={mSlide.alt} />
              {mSlide.sponsored ? <span className="dp-sponsored-tag">Sponsored</span> : null}
            </div>
          ))}
        </div>

        {count > 1 ? (
          <>
            <button
              type="button"
              className="dp-carousel-arrow prev"
              aria-label="Previous banner slide"
              onClick={() => {
                setPaused(true);
                const next = (slideIdx - 1 + count) % count;
                setSlideIdx(next);
                scrollToSlide(next);
              }}
            >
              <span className="dp-carousel-arrow-circle">
                <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
              </span>
            </button>
            <button
              type="button"
              className="dp-carousel-arrow next"
              aria-label="Next banner slide"
              onClick={() => {
                setPaused(true);
                const next = (slideIdx + 1) % count;
                setSlideIdx(next);
                scrollToSlide(next);
              }}
            >
              <span className="dp-carousel-arrow-circle">
                <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
              </span>
            </button>
          </>
        ) : null}

        {count > 1 || phoneSlides.length > 1 ? (
          <>
            {count > 1 ? (
              <div className="dp-carousel-dots-row dp-carousel-desktop-only" role="group" aria-label="Banner slide controls">
                {slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`dp-dot ${idx === slideIdx ? "is-active" : ""}`}
                    aria-label={`Slide ${idx + 1}`}
                    aria-pressed={idx === slideIdx}
                    onClick={() => {
                      setPaused(true);
                      setSlideIdx(idx);
                      scrollToSlide(idx);
                    }}
                  />
                ))}
                <button
                  type="button"
                  className="dp-carousel-pause"
                  aria-label={paused ? "Play carousel" : "Pause carousel"}
                  onClick={() => setPaused((p) => !p)}
                >
                  {paused ? <Play size={10} strokeWidth={2} /> : <Pause size={10} strokeWidth={2} />}
                </button>
              </div>
            ) : null}

            {phoneSlides.length > 1 ? (
              <div className="dp-carousel-dots-row dp-carousel-mobile-dots" role="group" aria-label="Banner slide controls">
                {phoneSlides.map((ms, idx) => (
                  <button
                    key={ms.key}
                    type="button"
                    className={`dp-dot ${idx === slideIdx % phoneSlides.length ? "is-active" : ""}`}
                    aria-label={`Mobile slide ${idx + 1}`}
                    aria-pressed={idx === slideIdx % phoneSlides.length}
                    onClick={() => {
                      setPaused(true);
                      setSlideIdx(idx);
                      scrollToSlide(idx);
                    }}
                  />
                ))}
                <button
                  type="button"
                  className="dp-carousel-pause"
                  aria-label={paused ? "Play carousel" : "Pause carousel"}
                  onClick={() => setPaused((p) => !p)}
                >
                  {paused ? <Play size={10} strokeWidth={2} /> : <Pause size={10} strokeWidth={2} />}
                </button>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}

export function DesignPreviewClient({
  siteName,
  logoPath,
  firstName,
  stripItems,
  categorySections,
  bannerSlides,
  footerCategories,
  initialView = "1b",
  initialStripSlug = "for-you",
  initialHideToolbar = false,
}: {
  siteName: string;
  logoPath: string;
  firstName: string;
  stripItems: PreviewStripItem[];
  categorySections: PreviewCategoryGroup[];
  bannerSlides: PreviewBannerSlide[];
  footerCategories: { id: string; name: string; href: string }[];
  initialView?: "1a" | "1b" | "category" | "states";
  initialStripSlug?: string;
  initialHideToolbar?: boolean;
}) {
  const [view, setView] = useState<"1a" | "1b" | "category" | "states">(initialView);
  const [activeStripSlug, setActiveStripSlug] = useState<string>(initialStripSlug || "for-you");
  const [hideToolbar, setHideToolbar] = useState<boolean>(initialHideToolbar);
  const [textZoom200, setTextZoom200] = useState<boolean>(false);
  const [pincode, setPincode] = useState<string>("");
  const [pinDraft, setPinDraft] = useState<string>("");
  const [pinOpen, setPinOpen] = useState(false);
  const [pinError, setPinError] = useState("");
  const [cartMap, setCartMap] = useState<Record<string, number>>({
    "aangan-light": 1,
    "patra-pencils": 5,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [activeBucket, setActiveBucket] = useState<number>(99900);
  const [seoExpanded, setSeoExpanded] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [optionSheetProduct, setOptionSheetProduct] = useState<PreviewProduct | null>(null);
  const [mobileSearchFixed, setMobileSearchFixed] = useState(false);
  const [isTabletOrMobile, setIsTabletOrMobile] = useState(false);
  const [stripCanLeft, setStripCanLeft] = useState(false);
  const [stripCanRight, setStripCanRight] = useState(false);
  const [catCols, setCatCols] = useState<10 | 8 | 6 | 4>(10);

  const row1SentinelRef = useRef<HTMLDivElement>(null);
  const stripTrackRef = useRef<HTMLDivElement>(null);
  const pinWrapRef = useRef<HTMLDivElement>(null);
  const pinBtnRef = useRef<HTMLButtonElement>(null);
  const pinInputRef = useRef<HTMLInputElement>(null);

  const totalCartUnits = useMemo(
    () => Object.values(cartMap).reduce((sum, n) => sum + n, 0),
    [cartMap],
  );

  // Deduplicated verified top-level categories from live DB sections
  const verifiedCategories = useMemo(() => {
    const seen = new Set<string>();
    const out: PreviewCategoryGroup["categories"] = [];
    for (const grp of categorySections) {
      for (const cat of grp.categories) {
        if (!seen.has(cat.id)) {
          seen.add(cat.id);
          out.push(cat);
        }
      }
    }
    return out;
  }, [categorySections]);

  // Responsive breakpoint sync for compact header (<1024px) & Shop by Category column caps (10/8/6/4)
  useEffect(() => {
    const syncBreakpoints = () => {
      const w = window.innerWidth;
      setIsTabletOrMobile(w < 1024);
      if (w >= 1280) setCatCols(10);
      else if (w >= 1024) setCatCols(8);
      else if (w >= 760) setCatCols(6);
      else setCatCols(4);
    };
    syncBreakpoints();
    window.addEventListener("resize", syncBreakpoints);
    return () => window.removeEventListener("resize", syncBreakpoints);
  }, []);

  // Fixed search box on scroll (<1024px) while strip scrolls normally
  useEffect(() => {
    const el = row1SentinelRef.current;
    if (!el || !isTabletOrMobile) {
      setMobileSearchFixed(false);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setMobileSearchFixed(!entry.isIntersecting);
      },
      { threshold: 0 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [isTabletOrMobile]);

  // Category strip overflow detection
  useEffect(() => {
    const el = stripTrackRef.current;
    if (!el) return;
    const update = () => {
      setStripCanLeft(el.scrollLeft > 4);
      setStripCanRight(el.scrollWidth - el.clientWidth - el.scrollLeft > 4);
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
  }, [stripItems.length]);

  useEffect(() => {
    if (pinOpen) {
      pinInputRef.current?.focus();
    }
  }, [pinOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (pinOpen) {
          setPinOpen(false);
          pinBtnRef.current?.focus();
        }
        setOptionSheetProduct(null);
      }
    };
    const onDocDown = (e: MouseEvent) => {
      if (pinOpen && pinWrapRef.current && !pinWrapRef.current.contains(e.target as Node)) {
        setPinOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDocDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDocDown);
    };
  }, [pinOpen]);

  function setQty(id: string, nextQty: number) {
    setCartMap((prev) => {
      const next = { ...prev };
      if (nextQty <= 0) delete next[id];
      else next[id] = nextQty;
      return next;
    });
  }

  function handleSavePincode(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = pinDraft.trim();
    if (!/^[1-9][0-9]{5}$/.test(cleaned)) {
      setPinError("Enter a valid 6-digit Indian pincode (starting with 1–9).");
      return;
    }
    setPincode(cleaned);
    setPinError("");
    setPinOpen(false);
    pinBtnRef.current?.focus();
  }

  function handleClearPincode() {
    setPincode("");
    setPinDraft("");
    setPinError("");
    setPinOpen(false);
    pinBtnRef.current?.focus();
  }

  const slidesToShow: PreviewBannerSlide[] =
    bannerSlides.length > 0
      ? bannerSlides
      : [
          {
            id: "fallback-big",
            slide_type: "big",
            alt_text: "Samsung SDI 18650 & EV Cells — High-Drain Stock",
            desktopSrc: "/catalog-0.webp",
            mobileSrc: "/catalog-0.webp",
          },
        ];

  const activeStripObj = stripItems.find((s) => s.slug === activeStripSlug);

  const categoryFilteredProducts = useMemo(() => {
    let base = PREVIEW_PRODUCTS;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      base = base.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.specLine.toLowerCase().includes(q),
      );
    }
    if (activeStripSlug !== "for-you" && activeStripSlug !== "all") {
      const byStrip = base.filter((p) => p.stripSlug === activeStripSlug);
      if (byStrip.length > 0) return byStrip;
    }
    return base;
  }, [activeStripSlug, searchQuery]);

  const bucketFilteredProducts = useMemo(
    () => PREVIEW_PRODUCTS.filter((p) => p.pricePaise < activeBucket),
    [activeBucket],
  );

  // Max 2 rows of Shop by Category, reserving final slot for single See all tile, zero repetition
  const maxVerifiedTiles = Math.max(0, catCols * 2 - 1);
  const visibleCategoryTiles = verifiedCategories.slice(0, maxVerifiedTiles);

  function selectStrip(slug: string) {
    setActiveStripSlug(slug);
    if (slug === "for-you") {
      if (view === "category" || view === "states") setView("1b");
    } else {
      setView("category");
    }
  }

  const isHomepage = view === "1a" || view === "1b";

  return (
    <div className={`dp-root ${textZoom200 ? "is-text-200" : ""}`} data-fixed-bottom-bar="true">
      <a href="#dp-main-content" className="dp-skip-link">
        Skip to main content
      </a>

      {/* Dev-Only Toolbar (Hidden cleanly in ?screenshot=1 or Hide mode) */}
      {!hideToolbar ? (
        <div className="dp-dev-bar" role="region" aria-label="Preview mode controls">
          <div className="dp-container dp-dev-bar-inner">
            <div className="dp-dev-badge">
              <span>STEP 3 PREVIEW</span>
              <span>·</span>
              <span>Sample product fixtures in cards/rails</span>
              <span>·</span>
              <span>{totalCartUnits} in cart</span>
            </div>
            <div className="dp-dev-nav" role="tablist" aria-label="Preview screens">
              <button
                type="button"
                role="tab"
                aria-selected={view === "1a"}
                className={`dp-dev-tab ${view === "1a" ? "is-active" : ""}`}
                onClick={() => {
                  setView("1a");
                  setActiveStripSlug("for-you");
                }}
              >
                A. Phase 1A Home
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "1b"}
                className={`dp-dev-tab ${view === "1b" ? "is-active" : ""}`}
                onClick={() => {
                  setView("1b");
                  setActiveStripSlug("for-you");
                }}
              >
                B. Phase 1A + 1B Home
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "category"}
                className={`dp-dev-tab ${view === "category" ? "is-active" : ""}`}
                onClick={() => {
                  setView("category");
                  if (activeStripSlug === "for-you") {
                    setActiveStripSlug(stripItems[0]?.slug || "all");
                  }
                }}
              >
                Category View
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "states"}
                className={`dp-dev-tab ${view === "states" ? "is-active" : ""}`}
                onClick={() => setView("states")}
              >
                States &amp; Footer Audit
              </button>
              <button
                type="button"
                className={`dp-dev-tab ${textZoom200 ? "is-active" : ""}`}
                onClick={() => setTextZoom200((z) => !z)}
              >
                Text 200%
              </button>
              <button
                type="button"
                className="dp-dev-tab"
                onClick={() => setHideToolbar(true)}
              >
                Hide toolbar
              </button>
            </div>
          </div>
        </div>
      ) : !initialHideToolbar ? (
        <button
          type="button"
          className="dp-dev-restore-fab"
          onClick={() => setHideToolbar(false)}
        >
          Show preview bar
        </button>
      ) : null}

      {/* Scroll Sentinel right above Row 1 / Row 2 search */}
      <div ref={row1SentinelRef} style={{ height: 1, marginBottom: -1, pointerEvents: "none" }} aria-hidden="true" />

      {/* UNIFIED WHITE HEADER + ADMIN CATEGORY STRIP BLOCK (No 48px Department Tabs) */}
      <header className="dp-header-block">
        <div className="dp-header-top-band">
          <div className="dp-container dp-header-row">
            <a
              href="#top"
              className="dp-wordmark"
              aria-label={`${siteName} home`}
              onClick={(e) => {
                e.preventDefault();
                setActiveStripSlug("for-you");
                if (view === "category" || view === "states") setView("1a");
              }}
            >
              <img src={logoPath} alt="" width={24} height={24} style={{ borderRadius: 6 }} />
              {siteName === "FolioSupply" ? (
                <span>
                  Folio<em>Supply</em>
                </span>
              ) : (
                <span>{siteName}</span>
              )}
            </a>

            {/* Integrated Header Pincode Selector (Order: Logo -> Pincode -> Search -> Account -> Returns -> Cart; Row 1 Right <1024px) */}
            <div ref={pinWrapRef} className="dp-pincode-wrap">
              <button
                ref={pinBtnRef}
                type="button"
                className="dp-hdr-pincode-btn"
                aria-expanded={pinOpen}
                aria-haspopup="dialog"
                aria-controls="dp-pincode-dialog"
                onClick={() => {
                  setPinDraft(pincode);
                  setPinError("");
                  setPinOpen((o) => !o);
                }}
              >
                <MapPin size={17} strokeWidth={1.75} className="dp-pincode-icon" aria-hidden="true" />
                <span className="dp-pincode-text">
                  <span className="dp-hdr-kicker">Deliver to</span>
                  <span className={`dp-hdr-label ${pincode ? "dp-pin-value" : ""}`}>
                    {pincode || "Set pincode"}
                    <ChevronDown size={13} strokeWidth={2} aria-hidden="true" />
                  </span>
                </span>
              </button>

              {pinOpen ? (
                <div
                  id="dp-pincode-dialog"
                  className="dp-pincode-panel"
                  role="dialog"
                  aria-label="Choose delivery pincode"
                >
                  <form onSubmit={handleSavePincode}>
                    <div className="dp-pincode-panel-head">
                      <strong>Choose delivery pincode</strong>
                      <button
                        type="button"
                        onClick={() => {
                          setPinOpen(false);
                          pinBtnRef.current?.focus();
                        }}
                        aria-label="Close pincode popover"
                        className="dp-pincode-close"
                      >
                        <X size={16} strokeWidth={1.75} />
                      </button>
                    </div>
                    <p className="dp-pincode-note">
                      Enter a 6-digit Indian pincode to set location preference for this preview.
                    </p>
                    <div className="dp-pincode-form-row">
                      <input
                        ref={pinInputRef}
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={pinDraft}
                        onChange={(e) => {
                          setPinDraft(e.target.value.replace(/\D/g, "").slice(0, 6));
                          if (pinError) setPinError("");
                        }}
                        placeholder="e.g. 560001"
                        aria-label="6-digit Indian pincode"
                        className="dp-pincode-input"
                      />
                      <button type="submit" className="dp-btn dp-btn-40 dp-btn-primary">
                        {pincode ? "Change" : "Apply"}
                      </button>
                    </div>
                    {pinError ? (
                      <p role="alert" className="dp-pincode-error">
                        {pinError}
                      </p>
                    ) : null}
                    {pincode ? (
                      <div className="dp-pincode-current-row">
                        <span>
                          Selected: <strong>{pincode}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={handleClearPincode}
                          className="dp-pincode-clear"
                        >
                          Clear
                        </button>
                      </div>
                    ) : null}
                  </form>
                </div>
              ) : null}
            </div>

            <div className="dp-search-slot">
              <form
                className={`dp-search-row-form ${mobileSearchFixed ? "is-fixed-mobile" : ""}`}
                onSubmit={(e) => {
                  e.preventDefault();
                  setView("category");
                }}
                role="search"
              >
                <div className="dp-search-box">
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search for products, brands and more"
                    aria-label="Search for products, brands and more"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      className="dp-search-submit"
                      aria-label="Clear search"
                      onClick={() => setSearchQuery("")}
                      style={{ color: "var(--dp-ink-muted)" }}
                    >
                      <X size={16} strokeWidth={1.75} />
                    </button>
                  ) : null}
                  <button type="submit" className="dp-search-submit" aria-label="Search">
                    <Search size={18} strokeWidth={1.9} />
                  </button>
                </div>
              </form>
            </div>

            {/* Desktop Actions (>=1024px) */}
            <nav className="dp-header-actions" aria-label="Account and cart navigation">
              <Link href="/account" className="dp-hdr-link">
                <span className="dp-hdr-kicker">
                  {firstName ? `Hello, ${firstName}` : "Hello, sign in"}
                </span>
                <span className="dp-hdr-label">
                  Account <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />
                </span>
              </Link>
              <Link href="/orders" className="dp-hdr-link">
                <span className="dp-hdr-kicker">Returns</span>
                <span className="dp-hdr-label">&amp; Orders</span>
              </Link>
              <Link href="/cart" className="dp-cart-btn" aria-label={`Cart (${totalCartUnits} items)`}>
                <span className="dp-cart-icon">
                  <ShoppingCart size={20} strokeWidth={2} />
                  <span className="dp-cart-badge">{totalCartUnits}</span>
                </span>
                <span>Cart</span>
              </Link>
            </nav>
          </div>
        </div>

        {/* Joined Category Strip (Matches admin-managed home_category_strip order & icons) */}
        <nav className="dp-strip-bar" aria-label="Shop by category strip">
          <div className="dp-container dp-strip-inner">
            {stripCanLeft ? (
              <button
                type="button"
                className="dp-strip-arrow prev"
                aria-label="Scroll categories left"
                onClick={() =>
                  stripTrackRef.current?.scrollBy({ left: -240, behavior: "smooth" })
                }
              >
                <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            ) : null}

            <div ref={stripTrackRef} className="dp-strip-track">
              <button
                type="button"
                className={`dp-strip-item ${isHomepage && activeStripSlug === "for-you" ? "is-active" : ""}`}
                aria-current={isHomepage && activeStripSlug === "for-you" ? "page" : undefined}
                onClick={() => selectStrip("for-you")}
              >
                <span className="dp-strip-icon-box" aria-hidden="true">
                  <StrokeIcon name="ShoppingBag" size={20} />
                </span>
                <span className="dp-strip-label">For You</span>
              </button>

              {stripItems.map((item) => {
                const isActive = activeStripSlug === item.slug && view === "category";
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`dp-strip-item ${isActive ? "is-active" : ""}`}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => selectStrip(item.slug)}
                  >
                    <span className="dp-strip-icon-box" aria-hidden="true">
                      <StrokeIcon name={item.icon} size={20} />
                    </span>
                    <span className="dp-strip-label">{item.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                className={`dp-strip-item ${view === "category" && activeStripSlug === "all" ? "is-active" : ""}`}
                aria-current={view === "category" && activeStripSlug === "all" ? "page" : undefined}
                onClick={() => selectStrip("all")}
              >
                <span className="dp-strip-icon-box" aria-hidden="true">
                  <StrokeIcon name="LayoutGrid" size={20} />
                </span>
                <span className="dp-strip-label">All categories</span>
              </button>
            </div>

            {stripCanRight ? (
              <button
                type="button"
                className="dp-strip-arrow next"
                aria-label="Scroll categories right"
                onClick={() =>
                  stripTrackRef.current?.scrollBy({ left: 240, behavior: "smooth" })
                }
              >
                <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </nav>
      </header>

      <main id="dp-main-content" className="dp-main">
        {/* VIEW A: Phase 1A Only Homepage (No Phase 1B modules) */}
        {view === "1a" ? (
          <div className="dp-container">
            <h1 className="dp-sr-only">
              {siteName}: buy from manufacturers, wholesalers and shops
            </h1>

            <PreviewCarousel
              slides={slidesToShow}
              slideIdx={slideIdx}
              setSlideIdx={setSlideIdx}
              paused={paused}
              setPaused={setPaused}
            />

            <section className="dp-1a-cats" aria-labelledby="dp-1a-cats-heading">
              <div className="dp-section-head">
                <h2 id="dp-1a-cats-heading" className="dp-section-title">
                  Product Categories
                </h2>
                <Link href="/categories" className="dp-see-all">
                  <span>View all categories →</span>
                </Link>
              </div>

              {categorySections.map((group) => (
                <div key={group.id} className="dp-1a-group">
                  <h3 className="dp-1a-group-title">{group.name}</h3>
                  <div className="dp-1a-grid">
                    {group.categories.map((cat) => (
                      <article key={cat.id} className="dp-1a-card">
                        <Link href={cat.href} className="dp-1a-tile-link">
                          <span className="dp-1a-icon" aria-hidden="true">
                            <StrokeIcon name={cat.icon} size={22} />
                          </span>
                          <span>{cat.name}</span>
                        </Link>
                        <ul className="dp-1a-sublist">
                          {cat.subcategories.slice(0, 4).map((sub) => (
                            <li key={sub.id}>
                              <Link href={sub.href}>{sub.name}</Link>
                            </li>
                          ))}
                        </ul>
                        <Link href={cat.href} className="dp-1a-viewall">
                          View all
                        </Link>
                      </article>
                    ))}
                  </div>
                </div>
              ))}

              <div className="dp-1a-footer-cta">
                <Link href="/categories" className="dp-btn dp-btn-40 dp-btn-secondary">
                  View all categories
                </Link>
              </div>
            </section>
          </div>
        ) : view === "1b" ? (
          /* VIEW B: Combined Phase 1A + 1B Homepage Preview */
          <div className="dp-container">
            <h1 className="dp-sr-only">
              {siteName}: buy from manufacturers, wholesalers and shops
            </h1>

            <PreviewCarousel
              slides={slidesToShow}
              slideIdx={slideIdx}
              setSlideIdx={setSlideIdx}
              paused={paused}
              setPaused={setPaused}
            />

            {/* Module 2: Promo Cards (Light Token Tints, Compact 160px First-Screen Layout) */}
            <section className="dp-section dp-promo-section" aria-labelledby="dp-promo-heading">
              <div className="dp-section-head">
                <h2 id="dp-promo-heading" className="dp-section-title">
                  Featured collections
                </h2>
              </div>
              <div className="dp-promo-grid">
                {PREVIEW_PROMO_CARDS.map((card) => (
                  <div key={card.id} className={`dp-promo-card tone-${card.tone}`}>
                    <div>
                      <div className="dp-promo-eyebrow">{card.eyebrow}</div>
                      <h3 className="dp-promo-title">{card.title}</h3>
                      <p className="dp-promo-sub">{card.subtitle}</p>
                      <a href={card.href} className="dp-promo-cta">
                        <span>{card.cta}</span>
                        <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
                      </a>
                    </div>
                    <div className="dp-promo-media">
                      <img src={card.image} alt={card.title} loading="lazy" />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Module 3: Shop by Category (<=2 rows, single final See all tile, Compact Laptop Tiles) */}
            {visibleCategoryTiles.length > 0 ? (
              <section className="dp-section dp-cat-tiles-section" aria-labelledby="dp-cat-tiles-heading">
                <div className="dp-section-head">
                  <h2 id="dp-cat-tiles-heading" className="dp-section-title">
                    Shop by category
                  </h2>
                </div>

                <div className="dp-cat-tiles-grid">
                  {visibleCategoryTiles.map((cat) => (
                    <Link key={cat.id} href={cat.href} className="dp-cat-tile">
                      <div className="dp-cat-tile-box">
                        <StrokeIcon name={cat.icon || "Folder"} size={24} />
                      </div>
                      <span className="dp-cat-tile-label">{cat.name}</span>
                    </Link>
                  ))}
                  <Link href="/categories" className="dp-cat-tile is-see-all">
                    <div className="dp-cat-tile-box">
                      <StrokeIcon name="LayoutGrid" size={24} />
                    </div>
                    <span className="dp-cat-tile-label">See all</span>
                  </Link>
                </div>
              </section>
            ) : null}

            {/* Product Rails (Strict <=1px Card Row Alignment) */}
            <ProductRail
              id="rail-workspace"
              title="Studio stationery, drinkware & carry"
              seeAllHref="#rail-workspace"
              products={PREVIEW_PRODUCTS.filter((p) => p.departmentSlug === "lifestyle")}
              cartMap={cartMap}
              onSetQty={setQty}
              onOpenOptions={setOptionSheetProduct}
            />

            <ProductRail
              id="rail-ev"
              title="EV cells, BMS & task lighting"
              seeAllHref="#rail-ev"
              products={PREVIEW_PRODUCTS.filter(
                (p) =>
                  p.departmentSlug === "ev-battery" ||
                  p.departmentSlug === "home-electrical" ||
                  p.departmentSlug === "solar-power-backup",
              )}
              cartMap={cartMap}
              onSetQty={setQty}
              onOpenOptions={setOptionSheetProduct}
            />

            {/* Price-Bucket Tabs */}
            <section className="dp-section" aria-labelledby="dp-buckets-heading">
              <div className="dp-section-head">
                <h2 id="dp-buckets-heading" className="dp-section-title">
                  Browse by budget
                </h2>
              </div>
              <div className="dp-bucket-tabs" role="tablist" aria-label="Budget filters">
                {[
                  { label: "Under ₹499", maxPaise: 49900 },
                  { label: "Under ₹999", maxPaise: 99900 },
                  { label: "Under ₹1,999", maxPaise: 199900 },
                  { label: "Under ₹4,999", maxPaise: 499900 },
                ].map((b) => (
                  <button
                    key={b.maxPaise}
                    type="button"
                    role="tab"
                    aria-selected={activeBucket === b.maxPaise}
                    className={`dp-bucket-tab ${activeBucket === b.maxPaise ? "is-active" : ""}`}
                    onClick={() => setActiveBucket(b.maxPaise)}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              <div className="dp-rail-track">
                {bucketFilteredProducts.slice(0, 6).map((p) => (
                  <div key={p.id} className="dp-rail-slot">
                    <PreviewProductCard
                      product={p}
                      qty={cartMap[p.id] || 0}
                      onSetQty={setQty}
                      onOpenOptions={setOptionSheetProduct}
                    />
                  </div>
                ))}
              </div>
            </section>

            {/* Shop by Brand */}
            <section className="dp-section" aria-labelledby="dp-brands-heading">
              <div className="dp-section-head">
                <h2 id="dp-brands-heading" className="dp-section-title">
                  Shop by brand
                </h2>
              </div>
              <div className="dp-brands-grid">
                {PREVIEW_BRANDS.map((br) => (
                  <Link key={br.id} href={br.href} className="dp-brand-tile">
                    <div className="dp-brand-mark">{br.name}</div>
                    <div style={{ fontSize: 12, color: "var(--dp-ink-muted)" }}>{br.tagline}</div>
                    <span style={{ fontSize: 11, fontWeight: 600, color: "var(--dp-brand)" }}>
                      Browse brand ›
                    </span>
                  </Link>
                ))}
              </div>
            </section>

            {/* Light Trust Strip */}
            <section className="dp-section" aria-label="Marketplace standards">
              <div className="dp-trust-strip">
                {PREVIEW_TRUST_ITEMS.map((item) => (
                  <div key={item.id} className="dp-trust-item">
                    <span className="dp-trust-icon">
                      <StrokeIcon name={item.icon} size={20} />
                    </span>
                    <div>
                      <div className="dp-trust-title">{item.title}</div>
                      <div className="dp-trust-desc">{item.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Shopper-Friendly Catalog Intro & Popular Links */}
            <section className="dp-section dp-seo-box" aria-labelledby="dp-seo-heading">
              <h2 id="dp-seo-heading" className="dp-section-title" style={{ marginBottom: 10 }}>
                Source workshop components, power backup &amp; stationery on {siteName}
              </h2>
              <p className={`dp-seo-copy ${seoExpanded ? "" : "is-clamped"}`}>
                {siteName} connects makers, battery builders, workshops, offices, and studios directly with verified manufacturers and wholesalers across India. Every product shows delivered unit pricing upfront alongside core specifications, minimum order quantities, and available seller options.
                {seoExpanded
                  ? " Explore prismatic and cylindrical EV cells, LiFePO4 BMS controllers, pure sine solar inverters, soldering stations, lighting, archival stationery, and everyday drinkware."
                  : ""}
              </p>
              <button
                type="button"
                className="dp-btn dp-btn-32 dp-btn-text"
                style={{ paddingInline: 0, marginTop: 4 }}
                onClick={() => setSeoExpanded((s) => !s)}
              >
                {seoExpanded ? "Show less" : "Read more"}
              </button>

              {footerCategories.length > 0 ? (
                <div className="dp-popular-searches">
                  <strong>Popular categories:</strong>
                  {footerCategories.map((c) => (
                    <Link key={c.id} href={c.href}>
                      {c.name}
                    </Link>
                  ))}
                </div>
              ) : null}
            </section>
          </div>
        ) : view === "category" ? (
          /* CATEGORY LISTING VIEW */
          <div className="dp-container">
            <div style={{ marginBottom: 20 }}>
              <h1 className="dp-section-title" style={{ fontSize: "clamp(22px, 2.5vw, 30px)" }}>
                {activeStripSlug === "all"
                  ? "All Storefront Categories"
                  : activeStripObj?.label || "All Products"}
              </h1>
              <p style={{ margin: "6px 0 0", color: "var(--dp-ink-muted)" }}>
                {activeStripObj
                  ? `Showing matching sample products for ${activeStripObj.label}.`
                  : "Browse products across all departments and categories."}
              </p>
            </div>

            <div className="dp-catalog-split">
              <aside className="dp-facet-sidebar" aria-label="Filters">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <strong>Filters</strong>
                  <button
                    type="button"
                    className="dp-btn dp-btn-32 dp-btn-text"
                    style={{ paddingInline: 0 }}
                    onClick={() => {
                      setSearchQuery("");
                      setActiveStripSlug("all");
                    }}
                  >
                    Clear all
                  </button>
                </div>
                <div style={{ borderTop: "1px solid var(--dp-border-subtle)", paddingBlock: 12 }}>
                  <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Availability</div>
                  <label style={{ display: "flex", gap: 8, fontSize: 13 }}>
                    <input type="checkbox" defaultChecked /> In stock only
                  </label>
                </div>
                <div style={{ borderTop: "1px solid var(--dp-border-subtle)", paddingBlock: 12 }}>
                  <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Max delivered price</div>
                  <input
                    aria-label="Max price in rupees"
                    placeholder="e.g. 5000"
                    style={{
                      width: "100%",
                      height: 36,
                      padding: "0 10px",
                      border: "1px solid var(--dp-border-default)",
                      borderRadius: 6,
                    }}
                  />
                </div>
                <div style={{ borderTop: "1px solid var(--dp-border-subtle)", paddingBlock: 12 }}>
                  <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Categories</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
                    {stripItems.slice(0, 6).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setActiveStripSlug(s.slug)}
                        style={{
                          textAlign: "left",
                          border: 0,
                          background: "transparent",
                          padding: "2px 0",
                          cursor: "pointer",
                          font: "inherit",
                          color: activeStripSlug === s.slug ? "var(--dp-brand)" : "var(--dp-ink-secondary)",
                          fontWeight: activeStripSlug === s.slug ? 600 : 400,
                        }}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </aside>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
                  <span style={{ fontSize: 13, color: "var(--dp-ink-muted)" }}>
                    <strong>{categoryFilteredProducts.length}</strong> sample items shown
                  </span>
                  <button type="button" className="dp-btn dp-btn-32 dp-btn-secondary">
                    <SlidersHorizontal size={14} strokeWidth={1.75} aria-hidden="true" /> Sort: Relevance
                  </button>
                </div>
                <div className="dp-catalog-grid">
                  {categoryFilteredProducts.map((p) => (
                    <PreviewProductCard
                      key={p.id}
                      product={p}
                      qty={cartMap[p.id] || 0}
                      onSetQty={setQty}
                      onOpenOptions={setOptionSheetProduct}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* TOKENS, CARD STATES & VERIFIED FOOTER AUDIT VIEW */
          <div className="dp-container">
            <div style={{ marginBottom: 24 }}>
              <h1 className="dp-section-title" style={{ fontSize: 30 }}>
                UI States &amp; Card Alignment Verification
              </h1>
            </div>

            <section className="dp-section">
              <h2 className="dp-section-title" style={{ marginBottom: 12 }}>
                ProductCard Row Alignment States (Single, Multi-Option, Quantity Stepper, MOQ, Bulk, OOS)
              </h2>
              <div className="dp-catalog-grid">
                <PreviewProductCard
                  product={PREVIEW_PRODUCTS[0]}
                  qty={0}
                  onSetQty={setQty}
                  onOpenOptions={setOptionSheetProduct}
                />
                <PreviewProductCard
                  product={PREVIEW_PRODUCTS[1]}
                  qty={2}
                  onSetQty={setQty}
                  onOpenOptions={setOptionSheetProduct}
                />
                <PreviewProductCard
                  product={PREVIEW_PRODUCTS[6]}
                  qty={0}
                  onSetQty={setQty}
                  onOpenOptions={setOptionSheetProduct}
                />
                <PreviewProductCard
                  product={PREVIEW_PRODUCTS[9]}
                  qty={0}
                  onSetQty={setQty}
                  onOpenOptions={setOptionSheetProduct}
                />
              </div>
            </section>

            <section className="dp-section">
              <h2 className="dp-section-title" style={{ marginBottom: 12 }}>
                Planned Footer Destinations Not Yet Built (Omitted from Shopper Footer)
              </h2>
              <div className="dp-ds-box">
                <ul style={{ margin: 0, paddingLeft: 18, color: "var(--dp-ink-muted)", fontSize: 13, lineHeight: 1.7 }}>
                  {PLANNED_MISSING_FOOTER_PAGES.map((label) => (
                    <li key={label}>{label}</li>
                  ))}
                </ul>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Aligned Dark Footer (Verified Live Destinations Only; Empty Groups Omitted) */}
      <footer className="dp-footer" aria-label="Storefront footer">
        <div className="dp-container dp-footer-upper">
          {VERIFIED_FOOTER_COLUMNS.map((col) => (
            <nav key={col.id} aria-labelledby={`dp-ft-${col.id}`}>
              <h2 id={`dp-ft-${col.id}`} className="dp-footer-heading">
                {col.heading}
              </h2>
              <ul className="dp-footer-list">
                {col.items.map((item) => (
                  <li key={item.label}>
                    <Link href={item.href}>{item.label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <nav aria-labelledby="dp-ft-cats">
            <h2 id="dp-ft-cats" className="dp-footer-heading">
              CATEGORIES
            </h2>
            <ul className="dp-footer-list">
              {footerCategories.slice(0, 5).map((c) => (
                <li key={c.id}>
                  <Link href={c.href}>{c.name}</Link>
                </li>
              ))}
              <li>
                <Link href="/categories">View all categories</Link>
              </li>
            </ul>
          </nav>
        </div>

        <div className="dp-footer-lower">
          <div className="dp-container dp-footer-lower-inner">
            <Link href="/categories" style={{ color: "var(--dp-footer-ink)", textDecoration: "none", fontWeight: 600 }}>
              Browse all categories
            </Link>
            <span>© 2026 {siteName}</span>
          </div>
        </div>
      </footer>

      {/* Mobile & Tablet Bottom Navigation (<1024px) */}
      <nav className="dp-mobile-bottom-nav" aria-label="Mobile bottom navigation">
        <button
          type="button"
          className={`dp-mobile-nav-tab ${isHomepage ? "is-active" : ""}`}
          onClick={() => {
            setView("1a");
            setActiveStripSlug("for-you");
          }}
        >
          <Home size={22} strokeWidth={1.75} aria-hidden="true" />
          <span>Home</span>
        </button>
        <button
          type="button"
          className={`dp-mobile-nav-tab ${view === "category" ? "is-active" : ""}`}
          onClick={() => selectStrip("all")}
        >
          <LayoutGrid size={22} strokeWidth={1.75} aria-hidden="true" />
          <span>Categories</span>
        </button>
        <Link href="/account" className="dp-mobile-nav-tab">
          <User size={22} strokeWidth={1.75} aria-hidden="true" />
          <span>Account</span>
        </Link>
        <Link href="/cart" className="dp-mobile-nav-tab">
          <span style={{ position: "relative", display: "inline-flex" }}>
            <ShoppingCart size={22} strokeWidth={1.75} aria-hidden="true" />
            <span className="dp-cart-badge" style={{ top: -6, right: -10 }}>
              {totalCartUnits}
            </span>
          </span>
          <span>Cart</span>
        </Link>
      </nav>

      {/* Multi-Variant Option Picker Sheet */}
      {optionSheetProduct && optionSheetProduct.options ? (
        <div
          className="dp-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Choose an option for ${optionSheetProduct.title}`}
          onClick={() => setOptionSheetProduct(null)}
        >
          <div className="dp-sheet" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 12, color: "var(--dp-ink-muted)" }}>{optionSheetProduct.brand}</div>
                <strong style={{ fontSize: 16 }}>{optionSheetProduct.title}</strong>
              </div>
              <button
                type="button"
                aria-label="Close options sheet"
                onClick={() => setOptionSheetProduct(null)}
                style={{ border: 0, background: "transparent", cursor: "pointer", padding: 6 }}
              >
                <X size={18} strokeWidth={1.5} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {optionSheetProduct.options.map((opt) => (
                <div
                  key={opt.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: 12,
                    border: "1px solid var(--dp-border-subtle)",
                    borderRadius: 10,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{opt.label}</div>
                    <div style={{ fontSize: 13, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                      {formatINR(opt.pricePaise)}{" "}
                      {opt.mrpPaise ? (
                        <span style={{ fontWeight: 400, color: "var(--dp-ink-muted)", textDecoration: "line-through" }}>
                          {formatINR(opt.mrpPaise)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="dp-btn dp-btn-32 dp-btn-primary"
                    onClick={() => {
                      setQty(optionSheetProduct.id, (cartMap[optionSheetProduct.id] || 0) + 1);
                      setOptionSheetProduct(null);
                    }}
                  >
                    Select &amp; Add
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
