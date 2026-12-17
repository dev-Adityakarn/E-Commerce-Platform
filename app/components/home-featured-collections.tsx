import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { SectionHeader } from "./ui/section-header";
import type { FeaturedCollectionCard } from "../lib/home-merchandising";

export function HomeFeaturedCollections({
  cards,
}: {
  cards: FeaturedCollectionCard[];
}) {
  if (!cards || cards.length === 0) return null;

  return (
    <section
      className="fs-home-section fs-promo-section"
      aria-labelledby="home-featured-heading"
    >
      <SectionHeader id="home-featured-heading" title="Featured collections" />
      <div className="fs-promo-grid">
        {cards.map((card) => (
          <article key={card.id} className={`fs-promo-card tone-${card.tone}`}>
            <div className="fs-promo-copy">
              <div className="fs-promo-eyebrow">{card.eyebrow}</div>
              <h3 className="fs-promo-title">{card.title}</h3>
              <p className="fs-promo-sub">{card.subtitle}</p>
              <Link href={card.href} className="fs-promo-cta">
                <span>{card.ctaLabel}</span>
                <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
            <div className="fs-promo-media">
              <img
                src={card.image}
                alt={card.imageAlt}
                width={118}
                height={118}
                loading="lazy"
                decoding="async"
              />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
