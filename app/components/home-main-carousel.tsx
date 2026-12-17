"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

export type CarouselSlideItem = {
  id: string;
  slide_type: "big" | "pair";
  alt_text: string;
  link_url: string | null;
  sponsored: boolean;
  desktopSrc: string;
  desktopSrcSet: string;
  mobileSrc: string;
  mobileSrcSet: string;
  mobile_is_legacy_2_1: boolean;
  right_alt_text: string;
  right_link_url: string | null;
  rightSrc: string;
  rightSrcSet: string;
  right_sponsored: boolean;
};

type PhoneSlide = {
  key: string;
  alt_text: string;
  link_url: string | null;
  sponsored: boolean;
  src: string;
  srcSet: string;
};

export function HomeMainCarousel({ slides }: { slides: CarouselSlideItem[] }) {
  const regionRef = useRef<HTMLElement>(null);
  const desktopTrackRef = useRef<HTMLDivElement>(null);
  const desktopSlideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const mobileTrackRef = useRef<HTMLDivElement>(null);
  const mobileSlideRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [mobileActiveIdx, setMobileActiveIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [slidesReady, setSlidesReady] = useState(false);

  const count = slides.length;

  const phoneSlides = useMemo<PhoneSlide[]>(() => {
    const out: PhoneSlide[] = [];
    for (const s of slides) {
      if (s.slide_type === "big") {
        if (!s.mobile_is_legacy_2_1) {
          out.push({
            key: `${s.id}-m`,
            alt_text: s.alt_text,
            link_url: s.link_url,
            sponsored: s.sponsored,
            src: s.mobileSrc,
            srcSet: s.mobileSrcSet,
          });
        }
      } else {
        out.push({
          key: `${s.id}-l`,
          alt_text: s.alt_text,
          link_url: s.link_url,
          sponsored: s.sponsored,
          src: s.desktopSrc,
          srcSet: s.desktopSrcSet,
        });
        if (s.rightSrc) {
          out.push({
            key: `${s.id}-r`,
            alt_text: s.right_alt_text || s.alt_text,
            link_url: s.right_link_url,
            sponsored: s.right_sponsored,
            src: s.rightSrc,
            srcSet: s.rightSrcSet,
          });
        }
      }
    }
    return out;
  }, [slides]);

  const phoneCount = phoneSlides.length;

  useEffect(() => {
    if (count <= 1 && phoneCount <= 1) return;
    const t = setTimeout(() => setSlidesReady(true), 3000);
    return () => clearTimeout(t);
  }, [count, phoneCount]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVis = () => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    const el = regionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setInView(entries[0].isIntersecting);
      },
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const root = desktopTrackRef.current;
    if (!root || count <= 1 || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting && e.intersectionRatio >= 0.55) {
            const idx = Number(e.target.getAttribute("data-slide-idx"));
            if (Number.isInteger(idx)) setActiveIdx(idx);
          }
        }
      },
      { root, threshold: 0.55 },
    );
    for (const s of desktopSlideRefs.current) if (s) io.observe(s);
    return () => io.disconnect();
  }, [count]);

  useEffect(() => {
    const root = mobileTrackRef.current;
    if (!root || phoneCount <= 1 || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting && e.intersectionRatio >= 0.55) {
            const idx = Number(e.target.getAttribute("data-slide-idx"));
            if (Number.isInteger(idx)) setMobileActiveIdx(idx);
          }
        }
      },
      { root, threshold: 0.55 },
    );
    for (const s of mobileSlideRefs.current) if (s) io.observe(s);
    return () => io.disconnect();
  }, [phoneCount]);

  const goTo = useCallback(
    (idx: number, userInitiated = false) => {
      setSlidesReady(true);
      if (userInitiated) setPlaying(false);
      if (count > 1) {
        const wrapped = ((idx % count) + count) % count;
        setActiveIdx(wrapped);
        const slide = desktopSlideRefs.current[wrapped];
        const track = desktopTrackRef.current;
        if (slide && track) {
          track.scrollTo({ left: slide.offsetLeft, behavior: reducedMotion ? "auto" : "smooth" });
        }
      }
      if (phoneCount > 1) {
        const mWrapped = ((idx % phoneCount) + phoneCount) % phoneCount;
        setMobileActiveIdx(mWrapped);
        const mSlide = mobileSlideRefs.current[mWrapped];
        const mTrack = mobileTrackRef.current;
        if (mSlide && mTrack) {
          mTrack.scrollTo({ left: mSlide.offsetLeft, behavior: reducedMotion ? "auto" : "smooth" });
        }
      }
    },
    [count, phoneCount, reducedMotion],
  );

  useEffect(() => {
    if ((count <= 1 && phoneCount <= 1) || !playing || hovered || focused || !inView || !tabVisible || reducedMotion) {
      return;
    }
    const timer = setInterval(() => {
      const isMobile = typeof window !== "undefined" && window.innerWidth < 760;
      goTo((isMobile ? mobileActiveIdx : activeIdx) + 1, false);
    }, 5000);
    return () => clearInterval(timer);
  }, [activeIdx, count, focused, goTo, hovered, inView, mobileActiveIdx, phoneCount, playing, reducedMotion, tabVisible]);

  if (count === 0) return null;

  return (
    <section
      ref={regionRef}
      className="home-main-carousel"
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured offers"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      {/* Desktop Carousel (5:1) */}
      <div className="home-main-desktop">
        <div className="home-main-stage">
          {count > 1 ? (
            <button
              type="button"
              className="carousel-arrow carousel-arrow-prev"
              aria-label="Previous banner"
              onClick={() => goTo(activeIdx - 1, true)}
            >
              <span className="carousel-arrow-circle">
                <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
              </span>
            </button>
          ) : null}

          <div ref={desktopTrackRef} className="home-main-track">
            {slides.map((s, idx) => {
              const isFirst = idx === 0;
              const isActive = idx === activeIdx;
              const showImgs = isFirst || slidesReady;

              return (
                <div
                  key={s.id}
                  ref={(el) => {
                    desktopSlideRefs.current[idx] = el;
                  }}
                  data-slide-idx={idx}
                  className="home-main-slide"
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${idx + 1} of ${count}`}
                >
                  {s.slide_type === "big" ? (
                    <>
                      {s.link_url ? (
                        <Link
                          href={s.link_url}
                          className="home-banner-link"
                          aria-label={s.alt_text}
                          tabIndex={isActive ? 0 : -1}
                        >
                          {showImgs ? (
                            <img
                              src={s.desktopSrc}
                              srcSet={s.desktopSrcSet || undefined}
                              sizes="(max-width: 1200px) 100vw, 1200px"
                              alt={s.alt_text}
                              width={2400}
                              height={480}
                              fetchPriority={isFirst ? "high" : "low"}
                              loading={isFirst ? "eager" : "lazy"}
                              decoding={isFirst ? "sync" : "async"}
                            />
                          ) : null}
                        </Link>
                      ) : (
                        <div className="home-banner-link">
                          {showImgs ? (
                            <img
                              src={s.desktopSrc}
                              srcSet={s.desktopSrcSet || undefined}
                              sizes="(max-width: 1200px) 100vw, 1200px"
                              alt={s.alt_text}
                              width={2400}
                              height={480}
                              fetchPriority={isFirst ? "high" : "low"}
                              loading={isFirst ? "eager" : "lazy"}
                              decoding={isFirst ? "sync" : "async"}
                            />
                          ) : null}
                        </div>
                      )}
                      {s.sponsored ? <span className="banner-sponsored-badge">Sponsored</span> : null}
                    </>
                  ) : (
                    <div className="home-pair-grid">
                      <div className="home-pair-half home-pair-half-left">
                        {s.link_url ? (
                          <Link
                            href={s.link_url}
                            className="home-banner-link"
                            aria-label={s.alt_text}
                            tabIndex={isActive ? 0 : -1}
                          >
                            {showImgs ? (
                              <img
                                src={s.desktopSrc}
                                srcSet={s.desktopSrcSet || undefined}
                                sizes="592px"
                                alt={s.alt_text}
                                width={1200}
                                height={480}
                                fetchPriority={isFirst ? "high" : "low"}
                                loading={isFirst ? "eager" : "lazy"}
                                decoding={isFirst ? "sync" : "async"}
                              />
                            ) : null}
                          </Link>
                        ) : (
                          <div className="home-banner-link">
                            {showImgs ? (
                              <img
                                src={s.desktopSrc}
                                srcSet={s.desktopSrcSet || undefined}
                                sizes="592px"
                                alt={s.alt_text}
                                width={1200}
                                height={480}
                                fetchPriority={isFirst ? "high" : "low"}
                                loading={isFirst ? "eager" : "lazy"}
                                decoding={isFirst ? "sync" : "async"}
                              />
                            ) : null}
                          </div>
                        )}
                        {s.sponsored ? <span className="banner-sponsored-badge">Sponsored</span> : null}
                      </div>

                      <div className="home-pair-half home-pair-half-right">
                        {s.right_link_url ? (
                          <Link
                            href={s.right_link_url}
                            className="home-banner-link"
                            aria-label={s.right_alt_text || s.alt_text}
                            tabIndex={isActive ? 0 : -1}
                          >
                            {showImgs && s.rightSrc ? (
                              <img
                                src={s.rightSrc}
                                srcSet={s.rightSrcSet || undefined}
                                sizes="592px"
                                alt={s.right_alt_text || s.alt_text}
                                width={1200}
                                height={480}
                                fetchPriority={isFirst ? "high" : "low"}
                                loading={isFirst ? "eager" : "lazy"}
                                decoding={isFirst ? "sync" : "async"}
                              />
                            ) : null}
                          </Link>
                        ) : (
                          <div className="home-banner-link">
                            {showImgs && s.rightSrc ? (
                              <img
                                src={s.rightSrc}
                                srcSet={s.rightSrcSet || undefined}
                                sizes="592px"
                                alt={s.right_alt_text || s.alt_text}
                                width={1200}
                                height={480}
                                fetchPriority={isFirst ? "high" : "low"}
                                loading={isFirst ? "eager" : "lazy"}
                                decoding={isFirst ? "sync" : "async"}
                              />
                            ) : null}
                          </div>
                        )}
                        {s.right_sponsored ? <span className="banner-sponsored-badge">Sponsored</span> : null}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {count > 1 ? (
            <button
              type="button"
              className="carousel-arrow carousel-arrow-next"
              aria-label="Next banner"
              onClick={() => goTo(activeIdx + 1, true)}
            >
              <span className="carousel-arrow-circle">
                <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
              </span>
            </button>
          ) : null}

          {count > 1 ? (
            <div className="carousel-controls carousel-controls-overlay">
              <div className="carousel-dots" role="tablist" aria-label="Choose a banner">
                {slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === activeIdx}
                    aria-label={`Go to banner ${idx + 1} of ${count}`}
                    className={`carousel-dot ${idx === activeIdx ? "is-active" : ""}`}
                    onClick={() => goTo(idx, true)}
                  >
                    <span className="carousel-dot-pip" aria-hidden="true" />
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="carousel-pause-btn"
                aria-label={playing ? "Pause banner autoplay" : "Play banner autoplay"}
                onClick={() => setPlaying((p) => !p)}
              >
                <span className="carousel-pause-circle">
                  {playing ? <Pause size={11} strokeWidth={2} aria-hidden="true" /> : <Play size={11} strokeWidth={2} aria-hidden="true" />}
                </span>
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Mobile Carousel (2.5:1 flattened slides) */}
      {phoneCount > 0 ? (
        <div className="home-main-mobile">
          <div
            ref={mobileTrackRef}
            className="home-main-track"
            onTouchStart={() => {
              setSlidesReady(true);
              setPlaying(false);
            }}
          >
            {phoneSlides.map((ps, idx) => {
              const isFirst = idx === 0;
              const isActive = idx === mobileActiveIdx;
              const showImg = isFirst || slidesReady;
              return (
                <div
                  key={ps.key}
                  ref={(el) => {
                    mobileSlideRefs.current[idx] = el;
                  }}
                  data-slide-idx={idx}
                  className="home-main-slide"
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${idx + 1} of ${phoneCount}`}
                >
                  {ps.link_url ? (
                    <Link
                      href={ps.link_url}
                      className="home-banner-link"
                      aria-label={ps.alt_text}
                      tabIndex={isActive ? 0 : -1}
                    >
                      {showImg ? (
                        <img
                          src={ps.src}
                          srcSet={ps.srcSet || undefined}
                          sizes="92vw"
                          alt={ps.alt_text}
                          width={1200}
                          height={480}
                          fetchPriority={isFirst ? "high" : "low"}
                          loading={isFirst ? "eager" : "lazy"}
                          decoding={isFirst ? "sync" : "async"}
                        />
                      ) : null}
                    </Link>
                  ) : (
                    <div className="home-banner-link">
                      {showImg ? (
                        <img
                          src={ps.src}
                          srcSet={ps.srcSet || undefined}
                          sizes="92vw"
                          alt={ps.alt_text}
                          width={1200}
                          height={480}
                          fetchPriority={isFirst ? "high" : "low"}
                          loading={isFirst ? "eager" : "lazy"}
                          decoding={isFirst ? "sync" : "async"}
                        />
                      ) : null}
                    </div>
                  )}
                  {ps.sponsored ? <span className="banner-sponsored-badge">Sponsored</span> : null}
                </div>
              );
            })}
          </div>

          {phoneCount > 1 ? (
            <div className="carousel-controls carousel-controls-overlay">
              {phoneCount > 5 ? (
                <span className="carousel-counter" aria-live="polite">
                  {mobileActiveIdx + 1} / {phoneCount}
                </span>
              ) : (
                <div className="carousel-dots" role="tablist" aria-label="Choose a banner">
                  {phoneSlides.map((ps, idx) => (
                    <button
                      key={ps.key}
                      type="button"
                      role="tab"
                      aria-selected={idx === mobileActiveIdx}
                      aria-label={`Go to banner ${idx + 1} of ${phoneCount}`}
                      className={`carousel-dot ${idx === mobileActiveIdx ? "is-active" : ""}`}
                      onClick={() => goTo(idx, true)}
                    >
                      <span className="carousel-dot-pip" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                className="carousel-pause-btn"
                aria-label={playing ? "Pause banner autoplay" : "Play banner autoplay"}
                onClick={() => setPlaying((p) => !p)}
              >
                <span className="carousel-pause-circle">
                  {playing ? <Pause size={11} strokeWidth={2} aria-hidden="true" /> : <Play size={11} strokeWidth={2} aria-hidden="true" />}
                </span>
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
