import {
  getCategoriesDirectory,
  getFooterCategories,
} from "../../lib/catalog-read.mjs";
import { publicPage } from "../../lib/seo";
import { getImageBaseUrl, getSiteName } from "../../lib/site-config.mjs";
import { Shell } from "../cart/order-view";
import { StorefrontFooter } from "../storefront-footer";
import { CategoriesDirectoryClient } from "./categories-directory-client";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const siteName = getSiteName();
  return publicPage(
    `All Categories | ${siteName}`,
    "/categories",
    `Browse all product categories and manufacturers on ${siteName}.`,
    { rawTitle: true },
  );
}

export default async function CategoriesDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{ cat?: string }>;
}) {
  const sp = await searchParams;
  const [{ grouped, topCategories }, footerCats] = await Promise.all([
    getCategoriesDirectory(),
    getFooterCategories(),
  ]);
  const initialNumber = sp.cat && /^\d+$/.test(sp.cat) ? Number(sp.cat) : null;

  return (
    <Shell footer={<StorefrontFooter categories={footerCats} />}>
      <h1 style={{ margin: "0 0 14px", fontSize: "clamp(24px, 2.5vw, 32px)" }}>
        All Categories
      </h1>
      <CategoriesDirectoryClient
        grouped={grouped}
        topCategories={topCategories}
        initialSelectedNumber={initialNumber}
        imageBaseUrl={getImageBaseUrl()}
      />
    </Shell>
  );
}
