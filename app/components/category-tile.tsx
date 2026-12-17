"use client";

import React from "react";
import Link from "next/link";
import { CategoryIconBadge } from "../admin/components/category-icon";

export function CategoryTile({
  name,
  displayName,
  href,
  icon,
  imageBaseUrl = "",
  countLabel,
  iconSize = 24,
  variant = "grid",
  className = "",
}: {
  name: string;
  displayName?: string;
  href: string;
  icon?: string | null;
  imageBaseUrl?: string;
  countLabel?: string;
  iconSize?: number;
  variant?: "grid" | "see-all";
  className?: string;
}) {
  const shown = displayName || name;
  return (
    <Link
      href={href}
      className={`fs-cat-tile ${variant === "see-all" ? "is-see-all" : ""} ${className}`.trim()}
      title={shown !== name ? name : undefined}
      aria-label={shown !== name ? name : undefined}
    >
      <div className="fs-cat-tile-box" aria-hidden="true">
        <CategoryIconBadge
          icon={icon || "Folder"}
          alt={name}
          size={iconSize}
          imageBaseUrl={imageBaseUrl}
        />
      </div>
      <span className="fs-cat-tile-label">{shown}</span>
      {countLabel ? <span className="fs-cat-tile-meta">{countLabel}</span> : null}
    </Link>
  );
}
