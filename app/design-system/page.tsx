import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { searchStorefrontProducts } from "../../lib/catalog-read.mjs";
import { getActorContext } from "../../lib/rbac.mjs";
import { Shell } from "../cart/order-view";
import { ForbiddenCard } from "../admin/components/forbidden-card";
import type { ProductCardData } from "../components/product-card";
import { DesignSystemClient } from "./design-system-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Design System · FolioSupply Internal",
  robots: { index: false, follow: false },
};

export default async function DesignSystemPage() {
  const actor = await getActorContext();
  if (!actor) {
    redirect("/login?next=/design-system");
  }

  if (!actor.isStaff) {
    return (
      <Shell>
        <div style={{ paddingBlock: 24 }}>
          <ForbiddenCard section="Design System" />
        </div>
      </Shell>
    );
  }

  const res = await searchStorefrontProducts({
    q: "",
    categoryNumber: null,
    brands: [],
    origins: [],
    priceMin: null,
    priceMax: null,
    inStockOnly: false,
    dynamicSpecs: {},
    sort: "relevance",
    page: 1,
    pageSize: 8,
  });

  const sampleProducts = (res?.products || []) as ProductCardData[];

  return (
    <Shell>
      <DesignSystemClient
        actorEmail={actor.account.email}
        sampleProducts={sampleProducts}
      />
    </Shell>
  );
}
