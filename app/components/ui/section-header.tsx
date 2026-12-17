import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Badge } from "./badge";

export function SectionHeader({
  id,
  title,
  subtitle,
  badge,
  seeAllHref,
  seeAllLabel = "See all",
  as: Heading = "h2",
  className = "",
}: {
  id?: string;
  title: string;
  subtitle?: string;
  badge?: string;
  seeAllHref?: string;
  seeAllLabel?: string;
  as?: "h1" | "h2" | "h3";
  className?: string;
}) {
  return (
    <div className={`fs-section-head ${className}`.trim()}>
      <div className="fs-section-title-col">
        <div className="fs-section-title-group">
          <Heading id={id} className="fs-section-title">
            {title}
          </Heading>
          {badge ? <Badge tone="neutral">{badge}</Badge> : null}
        </div>
        {subtitle ? <p className="fs-section-subtitle">{subtitle}</p> : null}
      </div>
      {seeAllHref ? (
        <Link href={seeAllHref} className="fs-see-all">
          <span>{seeAllLabel}</span>
          <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}
