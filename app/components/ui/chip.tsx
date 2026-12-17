"use client";

import React from "react";
import Link from "next/link";
import { X } from "lucide-react";

type ChipProps = {
  label: string;
  active?: boolean;
  removable?: boolean;
  href?: string;
  onClick?: () => void;
  className?: string;
  ariaLabel?: string;
};

export function Chip({
  label,
  active = false,
  removable = false,
  href,
  onClick,
  className = "",
  ariaLabel,
}: ChipProps) {
  const cls = `fs-chip ${active ? "is-active" : ""} ${className}`.trim();

  if (href) {
    return (
      <Link href={href} className={cls} aria-current={active ? "true" : undefined} aria-label={ariaLabel}>
        <span>{label}</span>
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        className={cls}
        aria-pressed={active}
        aria-label={ariaLabel || (removable ? `Remove ${label}` : label)}
        onClick={onClick}
      >
        <span>{label}</span>
        {removable ? <X size={14} strokeWidth={1.5} aria-hidden="true" /> : null}
      </button>
    );
  }

  return (
    <span className={cls}>
      <span>{label}</span>
    </span>
  );
}
