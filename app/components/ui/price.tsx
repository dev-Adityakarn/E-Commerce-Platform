import React from "react";
import { Badge } from "./badge";

export function formatINR(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100);
}

export function Price({
  pricePaise,
  mrpPaise,
  priorPricePaise,
  discountPercent,
  bulkHint,
  moq,
  suffix,
  size = "card",
}: {
  pricePaise: number;
  mrpPaise?: number | null;
  priorPricePaise?: number | null;
  discountPercent?: number;
  bulkHint?: string | null;
  moq?: number | null;
  suffix?: string;
  size?: "card" | "detail";
}) {
  const showMrp = typeof mrpPaise === "number" && mrpPaise > pricePaise;
  const showDiscount =
    typeof discountPercent === "number" &&
    discountPercent > 0 &&
    typeof priorPricePaise === "number" &&
    priorPricePaise > pricePaise;
  const minOrder = typeof moq === "number" && moq > 1 ? moq : null;

  return (
    <div className={`fs-price fs-price-${size}`}>
      <div className="fs-price-row">
        <strong className="fs-price-now">
          {pricePaise > 0 ? formatINR(pricePaise) : "See product"}
          {suffix && pricePaise > 0 ? <span className="fs-price-suffix"> {suffix}</span> : null}
        </strong>
        {showMrp ? <span className="fs-price-mrp">{formatINR(mrpPaise!)}</span> : null}
        {showDiscount ? (
          <Badge
            tone="success"
            title={`Lowest 30-day prior selling price: ${formatINR(priorPricePaise!)}`}
          >
            {discountPercent}% off
          </Badge>
        ) : null}
      </div>
      {bulkHint ? <div className="fs-price-bulk">{bulkHint}</div> : null}
      {minOrder ? <div className="fs-price-moq">Min. order {minOrder} pcs</div> : null}
    </div>
  );
}
