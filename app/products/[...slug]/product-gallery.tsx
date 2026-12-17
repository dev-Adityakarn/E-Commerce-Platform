"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";

export type GalleryPhoto = {
  id: string;
  url400: string;
  url800: string;
  url1600: string;
  srcSet?: string;
  alt_text: string;
  width?: number | null;
  height?: number | null;
  is_placeholder?: boolean;
};

export function ProductGallery({
  photos,
  fallbackTitle,
}: {
  photos: GalleryPhoto[];
  fallbackTitle: string;
}) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [mobileIdx, setMobileIdx] = useState(0);
  const [slidesReady, setSlidesReady] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [hoverZoom, setHoverZoom] = useState<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 50,
    y: 50,
  });

  const stripRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const touchStartYRef = useRef<number | null>(null);
  const mobileHeroRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setSlidesReady(true), 6000);
    return () => clearTimeout(t);
  }, []);

  const safePhotos: GalleryPhoto[] = photos.length
    ? photos
    : [
        {
          id: "placeholder",
          url400: "/placeholder-product.svg",
          url800: "/placeholder-product.svg",
          url1600: "/placeholder-product.svg",
          alt_text: `${fallbackTitle} image coming soon`,
          is_placeholder: true,
        },
      ];

  const activeIdx = Math.min(selectedIdx, safePhotos.length - 1);
  const active = safePhotos[activeIdx];
  const nextPhoto = safePhotos[(activeIdx + 1) % safePhotos.length];

  // Track mobile CSS scroll-snap active slide with zero scroll event listeners
  useEffect(() => {
    const root = stripRef.current;
    if (!root || safePhotos.length <= 1 || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const idx = Number(entry.target.getAttribute("data-slide-idx"));
            if (Number.isInteger(idx)) setMobileIdx(idx);
          }
        }
      },
      { root, threshold: 0.6 },
    );
    for (const el of slideRefs.current) {
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [safePhotos.length]);

  // Preload next image only after user navigates past initial image so LCP stays uncontended
  useEffect(() => {
    if (selectedIdx === 0 || !nextPhoto || nextPhoto.id === active.id) return;
    const img = new window.Image();
    img.src = nextPhoto.url800 || nextPhoto.url400;
  }, [active.id, nextPhoto, selectedIdx]);

  const stageSrcSet = (p: GalleryPhoto) =>
    p.is_placeholder || !p.url400
      ? p.srcSet
      : `${p.url400} 400w, ${p.url800} 800w, ${p.url1600} 1600w`;

  // Keyboard navigation inside lightbox
  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxOpen(false);
        setZoomed(false);
      } else if (e.key === "ArrowRight") {
        setSelectedIdx((i) => (i + 1) % safePhotos.length);
      } else if (e.key === "ArrowLeft") {
        setSelectedIdx((i) => (i - 1 + safePhotos.length) % safePhotos.length);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxOpen, safePhotos.length]);

  return (
    <div className="pdp-gallery">
      {/* Desktop Vertical Thumbnails + Sticky Zoomable Stage */}
      <div className="pdp-desktop-gallery">
        {safePhotos.length > 1 ? (
          <div className="pdp-thumbs" role="list" aria-label="Product thumbnails">
            {safePhotos.map((photo, idx) => (
              <button
                key={`${photo.id}-${idx}`}
                type="button"
                className={`pdp-thumb ${idx === activeIdx ? "is-active" : ""}`}
                onMouseEnter={() => {
                  setSlidesReady(true);
                  setSelectedIdx(idx);
                }}
                onFocus={() => {
                  setSlidesReady(true);
                  setSelectedIdx(idx);
                }}
                onClick={() => {
                  setSlidesReady(true);
                  setSelectedIdx(idx);
                }}
                aria-label={`View image ${idx + 1} of ${safePhotos.length}`}
                aria-current={idx === activeIdx ? "true" : undefined}
              >
                <img
                  src={photo.url400 || photo.url800}
                  alt=""
                  width={68}
                  height={68}
                  loading="lazy"
                  decoding="async"
                />
              </button>
            ))}
          </div>
        ) : null}

        <div
          className="pdp-main-stage"
          role="button"
          tabIndex={0}
          aria-label="Open full-screen product image viewer"
          onClick={() => {
            setZoomed(false);
            setLightboxOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setZoomed(false);
              setLightboxOpen(true);
            } else if (e.key === "ArrowRight") {
              setSelectedIdx((i) => (i + 1) % safePhotos.length);
            } else if (e.key === "ArrowLeft") {
              setSelectedIdx((i) => (i - 1 + safePhotos.length) % safePhotos.length);
            }
          }}
          onMouseEnter={() => setHoverZoom((z) => ({ ...z, active: !active.is_placeholder }))}
          onMouseLeave={() => setHoverZoom({ active: false, x: 50, y: 50 })}
          onMouseMove={(e) => {
            if (active.is_placeholder) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
            const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
            setHoverZoom({ active: true, x, y });
          }}
        >
          <img
            src={active.url800 || active.url400}
            srcSet={stageSrcSet(active)}
            sizes="(max-width: 760px) 100vw, 46vw"
            alt={active.alt_text || fallbackTitle}
            width={active.width || 800}
            height={active.height || 800}
            fetchPriority={activeIdx === 0 ? "high" : "auto"}
            loading="eager"
            decoding={activeIdx === 0 ? "sync" : "async"}
            style={{
              transform: hoverZoom.active ? "scale(1.8)" : "scale(1)",
              transformOrigin: `${hoverZoom.x}% ${hoverZoom.y}%`,
            }}
          />
          {!active.is_placeholder ? (
            <span className="pdp-zoom-pill" aria-hidden="true">
              <ZoomIn size={14} /> Click to expand
            </span>
          ) : null}
        </div>
      </div>

      {/* Mobile Native CSS Scroll-Snap Swipe Gallery */}
      <div className="pdp-mobile-gallery">
        <div
          ref={stripRef}
          className="pdp-mobile-strip"
          role="region"
          aria-label="Product photo slider"
          onTouchStart={() => setSlidesReady(true)}
          onScroll={() => setSlidesReady(true)}
        >
          {safePhotos.map((photo, idx) => (
            <div
              key={`${photo.id}-m-${idx}`}
              ref={(el) => {
                slideRefs.current[idx] = el;
              }}
              data-slide-idx={idx}
              className="pdp-mobile-slide"
              onClick={() => {
                setSlidesReady(true);
                setSelectedIdx(idx);
                setZoomed(false);
                setLightboxOpen(true);
              }}
            >
              {idx === 0 || slidesReady ? (
                <img
                  ref={idx === 0 ? mobileHeroRef : undefined}
                  src={photo.url800 || photo.url400}
                  srcSet={stageSrcSet(photo)}
                  sizes="(max-width: 760px) 100vw, 46vw"
                  alt={photo.alt_text || `${fallbackTitle} – image ${idx + 1}`}
                  width={photo.width || 800}
                  height={photo.height || 800}
                  loading={idx === 0 ? "eager" : "lazy"}
                  fetchPriority={idx === 0 ? "high" : "low"}
                  decoding={idx === 0 ? "sync" : "async"}
                />
              ) : null}
            </div>
          ))}
        </div>
        {safePhotos.length > 1 ? (
          <div className="pdp-mobile-indicators">
            <span className="pdp-counter" aria-live="polite">
              {mobileIdx + 1} / {safePhotos.length}
            </span>
            <div className="pdp-dots">
              {safePhotos.map((p, idx) => (
                <button
                  key={`${p.id}-dot-${idx}`}
                  type="button"
                  aria-label={`Go to image ${idx + 1}`}
                  className={idx === mobileIdx ? "is-active" : undefined}
                  onClick={() => {
                    slideRefs.current[idx]?.scrollIntoView({
                      behavior: "smooth",
                      block: "nearest",
                      inline: "start",
                    });
                  }}
                />
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* Fullscreen Lightbox Viewer (Desktop Keyboard/Arrows + Mobile Pinch & Swipe Down Close) */}
      {lightboxOpen ? (
        <div
          className="pdp-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen product images"
          onTouchStart={(e) => {
            if (e.touches.length === 1) touchStartYRef.current = e.touches[0].clientY;
          }}
          onTouchEnd={(e) => {
            if (touchStartYRef.current !== null && e.changedTouches.length === 1) {
              const dy = e.changedTouches[0].clientY - touchStartYRef.current;
              if (dy > 85) {
                setLightboxOpen(false);
                setZoomed(false);
              }
            }
            touchStartYRef.current = null;
          }}
        >
          <div className="pdp-lightbox-top">
            <span>
              {activeIdx + 1} / {safePhotos.length}
            </span>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="pdp-lb-btn"
                aria-label={zoomed ? "Zoom out" : "Zoom in"}
                onClick={() => setZoomed((z) => !z)}
              >
                {zoomed ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
              </button>
              <button
                type="button"
                className="pdp-lb-btn"
                aria-label="Close image viewer"
                onClick={() => {
                  setLightboxOpen(false);
                  setZoomed(false);
                }}
              >
                <X size={20} />
              </button>
            </div>
          </div>

          <div className="pdp-lightbox-stage">
            {safePhotos.length > 1 ? (
              <button
                type="button"
                className="pdp-lb-arrow pdp-lb-prev"
                aria-label="Previous image"
                onClick={() => setSelectedIdx((i) => (i - 1 + safePhotos.length) % safePhotos.length)}
              >
                <ChevronLeft size={24} />
              </button>
            ) : null}

            <div className={`pdp-lb-img-wrap ${zoomed ? "is-zoomed" : ""}`}>
              <img
                src={active.url1600 || active.url800 || active.url400}
                alt={active.alt_text || fallbackTitle}
                onClick={() => setZoomed((z) => !z)}
              />
            </div>

            {safePhotos.length > 1 ? (
              <button
                type="button"
                className="pdp-lb-arrow pdp-lb-next"
                aria-label="Next image"
                onClick={() => setSelectedIdx((i) => (i + 1) % safePhotos.length)}
              >
                <ChevronRight size={24} />
              </button>
            ) : null}
          </div>

          {safePhotos.length > 1 ? (
            <div className="pdp-lb-thumbs">
              {safePhotos.map((photo, idx) => (
                <button
                  key={`${photo.id}-lb-${idx}`}
                  type="button"
                  className={idx === activeIdx ? "is-active" : undefined}
                  aria-label={`Select image ${idx + 1}`}
                  onClick={() => setSelectedIdx(idx)}
                >
                  <img src={photo.url400 || photo.url800} alt="" />
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
