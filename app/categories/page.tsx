import {
  getCategoriesDirectory,
} from "../../lib/catalog-read.mjs";
import { publicPage } from "../../lib/seo";
import { getImageBaseUrl, getSiteName } from "../../lib/site-config.mjs";
import { slugifyCategoryName } from "../../lib/slug-utils.mjs";
import { Shell } from "../cart/order-view";
import {
  getCachedFooterCategories,
} from "../lib/storefront-nav";
import { StorefrontFooter } from "../storefront-footer";
import {
  CategoriesDirectoryClient,
  type DirectoryCategory,
  type DirectoryGroup,
} from "./categories-directory-client";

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
  searchParams: Promise<{ cat?: string; department?: string }>;
}) {
  const sp = await searchParams;
  const [{ grouped, topCategories }, footerCats] = await Promise.all([
    getCategoriesDirectory(),
    getCachedFooterCategories(),
  ]);

  const groupedWithSlug: DirectoryGroup[] = grouped.map(
    (g: { id: string; name: string; categories: DirectoryCategory[] }) => ({
      ...g,
      slug: slugifyCategoryName(g.name),
    }),
  );

  const initialNumber = sp.cat && /^\d+$/.test(sp.cat) ? Number(sp.cat) : null;
  const initialDepartmentSlug =
    typeof sp.department === "string" && sp.department.trim()
      ? sp.department.trim().toLowerCase()
      : null;

  const matchedGroup = initialDepartmentSlug
    ? groupedWithSlug.find((g) => g.slug === initialDepartmentSlug) || null
    : null;

  return (
    <Shell
      activeDepartmentSlug={matchedGroup ? matchedGroup.slug : initialNumber ? null : "all"}
      footer={<StorefrontFooter categories={footerCats} />}
    >
      <CategoriesDirectoryClient
        grouped={groupedWithSlug}
        topCategories={topCategories}
        initialSelectedNumber={initialNumber}
        initialDepartmentSlug={initialDepartmentSlug}
        imageBaseUrl={getImageBaseUrl()}
      />
    </Shell>
  );
}
