import React from "react";

export function SkeletonLine({
  width = "100%",
  height = 14,
  className = "",
}: {
  width?: string | number;
  height?: number;
  className?: string;
}) {
  return (
    <div
      className={`fs-skel ${className}`.trim()}
      style={{ width, height }}
      aria-hidden="true"
    />
  );
}

export function SkeletonCard() {
  return (
    <div className="fs-card fs-card-skel" aria-hidden="true">
      <div className="fs-skel fs-card-skel-media" />
      <SkeletonLine width="42%" height={12} />
      <SkeletonLine width="88%" height={15} />
      <SkeletonLine width="64%" height={12} />
      <SkeletonLine width="48%" height={18} />
    </div>
  );
}
