"use client";

import React from "react";
import Link from "next/link";
import { Minus, Plus } from "lucide-react";

export function QuantityStepper({
  qty,
  moq = 1,
  stockQty,
  inStock = true,
  optionCount = 1,
  canQuickAdd = false,
  href,
  productName,
  pending = false,
  error,
  onAdd,
  onIncrement,
  onDecrement,
}: {
  qty: number;
  moq?: number;
  stockQty?: number | null;
  inStock?: boolean;
  optionCount?: number;
  canQuickAdd?: boolean;
  href: string;
  productName: string;
  pending?: boolean;
  error?: string | null;
  onAdd?: () => void;
  onIncrement?: () => void;
  onDecrement?: () => void;
}) {
  const safeMoq = Math.max(1, moq || 1);
  const canIncrement =
    !pending && (typeof stockQty !== "number" || stockQty <= 0 ? true : qty < stockQty);
  const hasMultipleOptions = optionCount > 1;

  return (
    <div className="fs-card-action-bar">
      <div className="fs-action-right">
        {!inStock ? (
          <span className="fs-oos-pill">Out of stock</span>
        ) : qty > 0 && canQuickAdd && !hasMultipleOptions ? (
          <div
            className="fs-stepper"
            role="group"
            aria-label={`Quantity in cart for ${productName}`}
          >
            <button
              type="button"
              className="fs-stepper-btn"
              aria-label={
                qty <= safeMoq
                  ? `Remove ${productName} from cart`
                  : `Decrease ${productName} quantity`
              }
              disabled={pending}
              onClick={onDecrement}
            >
              <Minus size={14} strokeWidth={2} aria-hidden="true" />
            </button>
            <span className="fs-stepper-val" aria-live="polite">
              {qty}
            </span>
            <button
              type="button"
              className="fs-stepper-btn"
              aria-label={`Increase ${productName} quantity`}
              disabled={!canIncrement}
              onClick={onIncrement}
            >
              <Plus size={14} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        ) : canQuickAdd && !hasMultipleOptions ? (
          <button
            type="button"
            className="fs-add-pill"
            disabled={pending}
            aria-label={`Add ${productName} to cart`}
            onClick={onAdd}
          >
            {pending ? "..." : "ADD"}
          </button>
        ) : (
          <Link
            href={href}
            className="fs-add-pill"
            aria-label={
              hasMultipleOptions
                ? `Choose from ${optionCount} options for ${productName}`
                : `View and add ${productName}`
            }
          >
            ADD
          </Link>
        )}
      </div>

      <div className="fs-options-slot">
        {hasMultipleOptions && inStock ? (
          <span className="fs-options-sub">{optionCount} options</span>
        ) : null}
        {error ? (
          <span className="fs-add-err" role="alert">
            {error}
          </span>
        ) : null}
      </div>
    </div>
  );
}
