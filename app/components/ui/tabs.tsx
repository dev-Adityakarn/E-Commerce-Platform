"use client";

import React from "react";
import Link from "next/link";

export type TabItem = {
  id: string;
  label: string;
  href?: string;
  count?: number;
  icon?: React.ReactNode;
};

export function Tabs({
  items,
  activeId,
  onSelect,
  ariaLabel,
  variant = "pill",
  className = "",
}: {
  items: TabItem[];
  activeId: string;
  onSelect?: (id: string) => void;
  ariaLabel: string;
  variant?: "pill" | "underline";
  className?: string;
}) {
  return (
    <div
      className={`fs-tabs fs-tabs-${variant} ${className}`.trim()}
      role={onSelect ? "tablist" : undefined}
      aria-label={ariaLabel}
    >
      {items.map((item) => {
        const isActive = item.id === activeId;
        const cls = `fs-tab-item ${isActive ? "is-active" : ""}`;
        const inner = (
          <>
            {item.icon ? <span className="fs-tab-icon">{item.icon}</span> : null}
            <span>{item.label}</span>
            {typeof item.count === "number" ? (
              <span className="fs-tab-count">({item.count})</span>
            ) : null}
          </>
        );

        if (item.href && !onSelect) {
          return (
            <Link
              key={item.id}
              href={item.href}
              className={cls}
              aria-current={isActive ? "page" : undefined}
            >
              {inner}
            </Link>
          );
        }

        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={cls}
            onClick={() => onSelect?.(item.id)}
          >
            {inner}
          </button>
        );
      })}
    </div>
  );
}
