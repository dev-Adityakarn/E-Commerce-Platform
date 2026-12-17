import React from "react";
import {
  BadgeIndianRupee,
  Building2,
  FileCheck2,
  ShieldCheck,
} from "lucide-react";
import { HOME_TRUST_ITEMS, type HomeTrustItem } from "../lib/home-merchandising";

function TrustIcon({ name }: { name: HomeTrustItem["icon"] }) {
  const props = { size: 20, strokeWidth: 1.75, "aria-hidden": true as const };
  switch (name) {
    case "FileCheck2":
      return <FileCheck2 {...props} />;
    case "BadgeIndianRupee":
      return <BadgeIndianRupee {...props} />;
    case "Building2":
      return <Building2 {...props} />;
    case "ShieldCheck":
      return <ShieldCheck {...props} />;
  }
}

export function HomeTrustStrip() {
  return (
    <section className="fs-home-section" aria-label="Marketplace standards">
      <div className="fs-trust-strip">
        {HOME_TRUST_ITEMS.map((item) => (
          <div key={item.id} className="fs-trust-item">
            <span className="fs-trust-icon" aria-hidden="true">
              <TrustIcon name={item.icon} />
            </span>
            <div>
              <h3 className="fs-trust-title">{item.title}</h3>
              <p className="fs-trust-desc">{item.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
