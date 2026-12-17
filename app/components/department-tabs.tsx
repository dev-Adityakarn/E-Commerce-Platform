"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { LayoutGrid, ShoppingBag } from "lucide-react";
import { CategoryIconBadge } from "../admin/components/category-icon";

export type NavDepartmentItem = {
  id: string;
  name: string;
  slug: string;
  leadIcon: string;
  categorySlugs: string[];
  categoryNumbers: number[];
};

function DepartmentTabsInner({
  departments,
  activeDepartmentSlug,
}: {
  departments: NavDepartmentItem[];
  activeDepartmentSlug?: string | null;
}) {
  const pathname = usePathname() || "/";
  const searchParams = useSearchParams();

  const deptParam = (searchParams.get("department") || "").trim().toLowerCase();
  const catParamRaw = (searchParams.get("cat") || "").trim();
  const catParamNum = /^\d+$/.test(catParamRaw) ? Number(catParamRaw) : null;

  let resolvedDept = "";

  if (pathname === "/") {
    resolvedDept = "for-you";
  } else if (pathname === "/categories") {
    if (deptParam) {
      const validDept = departments.find((d) => d.slug === deptParam);
      resolvedDept = validDept ? validDept.slug : "all";
    } else if (catParamNum !== null) {
      const match = departments.find((d) => d.categoryNumbers.includes(catParamNum));
      resolvedDept = match ? match.slug : "all";
    } else {
      resolvedDept = "all";
    }
  } else if (activeDepartmentSlug) {
    resolvedDept = activeDepartmentSlug.toLowerCase();
  } else if (pathname.startsWith("/categories/")) {
    const firstSegment = pathname.slice("/categories/".length).split("/")[0] || "";
    const match = departments.find((d) => d.categorySlugs.includes(firstSegment));
    resolvedDept = match ? match.slug : "all";
  } else if (deptParam) {
    resolvedDept = deptParam;
  }

  return (
    <nav className="dept-tabs-bar" aria-label="Departments navigation">
      <div className="fs-container dept-tabs-inner">
        <div className="dept-tabs-scroll">
          <Link
            href="/"
            className={`dept-tab ${resolvedDept === "for-you" ? "is-active" : ""}`}
            aria-current={resolvedDept === "for-you" ? "page" : undefined}
          >
            <ShoppingBag size={18} strokeWidth={1.5} aria-hidden="true" />
            <span>For You</span>
          </Link>

          {departments.map((dept) => {
            const isActive = resolvedDept === dept.slug;
            return (
              <Link
                key={dept.id}
                href={`/categories?department=${encodeURIComponent(dept.slug)}`}
                className={`dept-tab ${isActive ? "is-active" : ""}`}
                aria-current={isActive ? "page" : undefined}
              >
                <CategoryIconBadge icon={dept.leadIcon} size={18} />
                <span>{dept.name}</span>
              </Link>
            );
          })}

          <Link
            href="/categories"
            className={`dept-tab ${resolvedDept === "all" ? "is-active" : ""}`}
            aria-current={resolvedDept === "all" ? "page" : undefined}
          >
            <LayoutGrid size={18} strokeWidth={1.5} aria-hidden="true" />
            <span>All categories</span>
          </Link>
        </div>
      </div>
    </nav>
  );
}

export function DepartmentTabs({
  departments,
  activeDepartmentSlug,
}: {
  departments: NavDepartmentItem[];
  activeDepartmentSlug?: string | null;
}) {
  return (
    <Suspense
      fallback={
        <nav className="dept-tabs-bar" aria-label="Departments navigation">
          <div className="fs-container dept-tabs-inner">
            <div className="dept-tabs-scroll">
              <Link href="/" className="dept-tab">
                <ShoppingBag size={18} strokeWidth={1.5} aria-hidden="true" />
                <span>For You</span>
              </Link>
              {departments.map((dept) => (
                <Link
                  key={dept.id}
                  href={`/categories?department=${encodeURIComponent(dept.slug)}`}
                  className="dept-tab"
                >
                  <CategoryIconBadge icon={dept.leadIcon} size={18} />
                  <span>{dept.name}</span>
                </Link>
              ))}
              <Link href="/categories" className="dept-tab">
                <LayoutGrid size={18} strokeWidth={1.5} aria-hidden="true" />
                <span>All categories</span>
              </Link>
            </div>
          </div>
        </nav>
      }
    >
      <DepartmentTabsInner
        departments={departments}
        activeDepartmentSlug={activeDepartmentSlug}
      />
    </Suspense>
  );
}
