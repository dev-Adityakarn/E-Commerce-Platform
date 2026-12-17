import React from "react";

export type BadgeTone = "neutral" | "brand" | "success" | "danger";

export function Badge({
  tone = "neutral",
  children,
  title,
  className = "",
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
  title?: string;
  className?: string;
}) {
  return (
    <span className={`fs-badge fs-badge-${tone} ${className}`.trim()} title={title}>
      {children}
    </span>
  );
}
