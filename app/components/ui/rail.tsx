"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function Rail({
  ariaLabel,
  children,
  className = "",
}: {
  ariaLabel: string;
  children: React.ReactNode;
  className?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    const syncButtons = () => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      setCanPrev(el.scrollLeft > 4);
      setCanNext(maxScroll - el.scrollLeft > 4);
    };

    syncButtons();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncButtons) : null;
    ro?.observe(el);
    el.addEventListener("scroll", syncButtons, { passive: true });
    window.addEventListener("resize", syncButtons);

    return () => {
      ro?.disconnect();
      el.removeEventListener("scroll", syncButtons);
      window.removeEventListener("resize", syncButtons);
    };
  }, [children]);

  function scrollByDir(dir: -1 | 1) {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({
      left: dir * Math.max(280, el.clientWidth * 0.72),
      behavior: "smooth",
    });
  }

  return (
    <div className={`fs-rail-outer ${className}`.trim()}>
      <button
        type="button"
        className="fs-rail-arrow prev"
        aria-label={`Scroll ${ariaLabel} left`}
        disabled={!canPrev}
        onClick={() => scrollByDir(-1)}
      >
        <ChevronLeft size={18} strokeWidth={1.5} aria-hidden="true" />
      </button>

      <div ref={trackRef} className="fs-rail-track" role="region" aria-label={ariaLabel}>
        {React.Children.map(children, (child, idx) =>
          child == null ? null : (
            <div key={idx} className="fs-rail-slot">
              {child}
            </div>
          ),
        )}
      </div>

      <button
        type="button"
        className="fs-rail-arrow next"
        aria-label={`Scroll ${ariaLabel} right`}
        disabled={!canNext}
        onClick={() => scrollByDir(1)}
      >
        <ChevronRight size={18} strokeWidth={1.5} aria-hidden="true" />
      </button>
    </div>
  );
}
