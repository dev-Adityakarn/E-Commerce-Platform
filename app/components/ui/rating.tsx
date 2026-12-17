import React from "react";
import { Star } from "lucide-react";

/**
 * Only renders when real verified reviews exist (`reviewCount > 0 && rating > 0`).
 * Never renders fabricated or placeholder ratings.
 */
export function Rating({
  rating,
  reviewCount,
}: {
  rating?: number | null;
  reviewCount?: number | null;
}) {
  if (!rating || rating <= 0 || !reviewCount || reviewCount <= 0) {
    return null;
  }

  return (
    <div className="fs-rating" aria-label={`Rated ${rating.toFixed(1)} out of 5 from ${reviewCount} reviews`}>
      <span className="fs-rating-pill">
        <span>{rating.toFixed(1)}</span>
        <Star size={12} strokeWidth={1.75} fill="currentColor" aria-hidden="true" />
      </span>
      <span className="fs-rating-count">({reviewCount})</span>
    </div>
  );
}
