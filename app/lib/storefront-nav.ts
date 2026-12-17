import { cache } from "react";
import {
  getFooterCategories,
  getHomeCategorySections,
  getHomeMerchandisingData,
} from "../../lib/catalog-read.mjs";
import { slugifyCategoryName } from "../../lib/slug-utils.mjs";
import type { NavDepartmentItem } from "../components/department-tabs";
import type { HomeStripItem } from "../components/home-category-strip";

export const getCachedHomeSections = cache(async () => {
  return getHomeCategorySections();
});

export const getCachedFooterCategories = cache(async () => {
  return getFooterCategories();
});

export const getCachedHomeMerchandisingData = cache(async () => {
  return getHomeMerchandisingData();
});

export const getCachedHomeStripItems = cache(async (): Promise<HomeStripItem[]> => {
  const data = await getCachedHomeMerchandisingData();
  return (data?.stripItems || []) as HomeStripItem[];
});

function parseCategoryHref(href?: string): { slug: string; num: number | null } {
  const cleaned = String(href || "").replace(/^\/categories\//, "").trim();
  if (!cleaned) return { slug: "", num: null };
  const parts = cleaned.split("/");
  const slug = parts[0] || "";
  const num = parts[1] && /^\d+$/.test(parts[1]) ? Number(parts[1]) : null;
  return { slug, num };
}

export const getCachedNavDepartments = cache(
  async (): Promise<NavDepartmentItem[]> => {
    const sections = await getCachedHomeSections();
    return sections.map(
      (g: {
        id: string;
        name: string;
        categories: {
          id: string;
          name: string;
          href: string;
          icon: string | null;
        }[];
      }) => {
        const categorySlugs: string[] = [];
        const categoryNumbers: number[] = [];
        for (const cat of g.categories || []) {
          const parsed = parseCategoryHref(cat.href);
          if (parsed.slug) categorySlugs.push(parsed.slug);
          if (parsed.num !== null) categoryNumbers.push(parsed.num);
        }
        return {
          id: g.id,
          name: g.name,
          slug: slugifyCategoryName(g.name),
          leadIcon: g.categories[0]?.icon || "Folder",
          categorySlugs,
          categoryNumbers,
        };
      },
    );
  },
);

export function resolveDepartmentSlugForCategoryHref(
  departments: NavDepartmentItem[],
  href?: string | null,
): string | null {
  if (!href) return null;
  const parsed = parseCategoryHref(href);
  const found = departments.find(
    (d) =>
      (parsed.slug && d.categorySlugs.includes(parsed.slug)) ||
      (parsed.num !== null && d.categoryNumbers.includes(parsed.num)),
  );
  return found ? found.slug : null;
}
