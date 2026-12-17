"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { CategoryIconBadge } from "../admin/components/category-icon";

export type DirectoryCategory = {
  id: string;
  name: string;
  slug: string;
  category_number: number;
  icon: string | null;
  short_description: string | null;
  href: string;
  children: DirectoryCategory[];
  relatedCategories?: { id: string; name: string; href: string }[];
};

export type DirectoryGroup = {
  id: string;
  name: string;
  slug?: string;
  categories: DirectoryCategory[];
};

function CategoriesDirectoryInner({
  grouped,
  topCategories,
  initialSelectedNumber,
  initialDepartmentSlug,
  imageBaseUrl,
}: {
  grouped: DirectoryGroup[];
  topCategories: DirectoryCategory[];
  initialSelectedNumber: number | null;
  initialDepartmentSlug: string | null;
  imageBaseUrl: string;
}) {
  const searchParams = useSearchParams();
  const urlDept = searchParams.get("department");
  const urlCat = searchParams.get("cat");

  const activeDeptParam = useMemo(() => {
    if (urlDept !== null) return urlDept.trim().toLowerCase() || null;
    return initialDepartmentSlug;
  }, [urlDept, initialDepartmentSlug]);

  const activeCatNumber = useMemo(() => {
    if (urlCat && /^\d+$/.test(urlCat)) return Number(urlCat);
    if (urlDept !== null) return null;
    return initialSelectedNumber;
  }, [urlCat, urlDept, initialSelectedNumber]);

  const matchedDepartment = useMemo(() => {
    if (!activeDeptParam) return null;
    return grouped.find((g) => g.slug === activeDeptParam) || null;
  }, [grouped, activeDeptParam]);

  const invalidDepartment = Boolean(activeDeptParam && !matchedDepartment);

  const defaultSelected = useMemo(() => {
    if (activeCatNumber) {
      const found = topCategories.find((c) => c.category_number === activeCatNumber);
      if (found) return found.id;
    }
    return topCategories[0]?.id || "";
  }, [activeCatNumber, topCategories]);

  const [selectedId, setSelectedId] = useState(defaultSelected);

  const effectiveSelectedId = activeCatNumber
    ? topCategories.find((c) => c.category_number === activeCatNumber)?.id || selectedId
    : selectedId;

  const selected = useMemo(
    () => topCategories.find((c) => c.id === effectiveSelectedId) || topCategories[0],
    [topCategories, effectiveSelectedId],
  );

  if (topCategories.length === 0) {
    return (
      <div className="parcel">
        <p>No visible categories yet.</p>
      </div>
    );
  }

  return (
    <div className="cat-page-wrap">
      <nav className="crumb" aria-label="Breadcrumb">
        <Link href="/">Home</Link>
        <span> / </span>
        {matchedDepartment ? (
          <>
            <Link href="/categories">Categories</Link>
            <span> / </span>
            <span aria-current="page">{matchedDepartment.name}</span>
          </>
        ) : (
          <span aria-current="page">All Categories</span>
        )}
      </nav>

      <h1 className="cat-page-h1">
        {matchedDepartment ? matchedDepartment.name : "All Categories"}
      </h1>

      <nav className="cat-dept-filter-row" aria-label="Filter by department">
        <Link
          href="/categories"
          className={`fs-chip ${!matchedDepartment ? "is-active" : ""}`}
          aria-current={!matchedDepartment ? "page" : undefined}
        >
          All departments
        </Link>
        {grouped.map((grp) => {
          const isCurrent = matchedDepartment?.id === grp.id;
          return (
            <Link
              key={grp.id}
              href={`/categories?department=${encodeURIComponent(grp.slug || "")}`}
              className={`fs-chip ${isCurrent ? "is-active" : ""}`}
              aria-current={isCurrent ? "page" : undefined}
            >
              {grp.name} ({grp.categories.length})
            </Link>
          );
        })}
      </nav>

      {invalidDepartment ? (
        <div className="fs-notice" role="status">
          <span>
            Department “{activeDeptParam}” was not found. Showing all departments and categories.
          </span>
          <Link href="/categories" className="fs-notice-link">
            Reset to all categories
          </Link>
        </div>
      ) : null}

      {matchedDepartment ? (
        <section
          aria-label={`${matchedDepartment.name} categories`}
          className="cat-dept-grid-section"
        >
          <p className="cat-dept-lead">
            Showing all {matchedDepartment.categories.length} top-level categories in{" "}
            {matchedDepartment.name}.
          </p>
          <div className="cat-dept-grid">
            {matchedDepartment.categories.map((cat) => (
              <article key={cat.id} className="cat-dept-card">
                <div className="cat-dept-card-head">
                  <Link href={cat.href} className="cat-dept-card-title-link">
                    <span className="cat-dept-card-icon" aria-hidden="true">
                      <CategoryIconBadge
                        icon={cat.icon}
                        alt=""
                        size={26}
                        imageBaseUrl={imageBaseUrl}
                      />
                    </span>
                    <h2 className="cat-dept-card-title">{cat.name}</h2>
                  </Link>
                  <Link href={cat.href} className="cat-dir-viewall">
                    <span>View all</span>
                    <ChevronRight size={15} strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                </div>

                {cat.short_description ? (
                  <p className="cat-dept-card-desc">{cat.short_description}</p>
                ) : null}

                {cat.children.length > 0 ? (
                  <div className="cat-dir-chiplist">
                    {cat.children.map((sub) => (
                      <Link key={sub.id} href={sub.href} className="cat-dir-chip">
                        {sub.name}
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="cat-dept-card-empty">
                    Browse all products in {cat.name}.
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      ) : selected ? (
        <div className="cat-dir-shell">
          <nav className="cat-dir-rail" aria-label="Top-level categories">
            {grouped.map((grp) => (
              <div key={grp.id} className="cat-dir-group">
                <div className="cat-dir-group-label">{grp.name}</div>
                {grp.categories.map((cat) => {
                  const active = cat.id === selected.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      className={`cat-dir-rail-item ${active ? "is-selected" : ""}`}
                      aria-pressed={active}
                      onClick={() => setSelectedId(cat.id)}
                    >
                      <span className="cat-dir-rail-icon" aria-hidden="true">
                        <CategoryIconBadge
                          icon={cat.icon}
                          alt=""
                          size={20}
                          imageBaseUrl={imageBaseUrl}
                        />
                      </span>
                      <span className="cat-dir-rail-name">{cat.name}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <section className="cat-dir-panel" aria-labelledby="cat-dir-selected-heading">
            <div className="cat-dir-panel-head">
              <div className="cat-dir-panel-title-wrap">
                <CategoryIconBadge
                  icon={selected.icon}
                  alt=""
                  size={24}
                  imageBaseUrl={imageBaseUrl}
                />
                <h2 id="cat-dir-selected-heading" className="cat-dir-panel-heading">
                  {selected.name}
                </h2>
              </div>
              <Link href={selected.href} className="cat-dir-viewall">
                View all →
              </Link>
            </div>

            <div className="cat-dir-sublist">
              {selected.children.map((sub) => (
                <div key={sub.id} className="cat-dir-subblock">
                  <div className="cat-dir-subhead">
                    <Link href={sub.href} className="cat-dir-sublink">
                      {sub.name}
                    </Link>
                    {sub.short_description ? (
                      <p className="cat-dir-subdesc">{sub.short_description}</p>
                    ) : null}
                  </div>

                  {sub.children.length > 0 ? (
                    <div className="cat-dir-chiplist">
                      {sub.children.map((leaf) => (
                        <Link key={leaf.id} href={leaf.href} className="cat-dir-chip">
                          {leaf.name}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>

            {selected.relatedCategories && selected.relatedCategories.length > 0 ? (
              <div className="cat-dir-related">
                <h3 className="cat-dir-related-heading">Related categories</h3>
                <div className="cat-dir-chiplist">
                  {selected.relatedCategories.map((rel) => (
                    <Link key={rel.id} href={rel.href} className="cat-dir-chip">
                      {rel.name}
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </div>
  );
}

export function CategoriesDirectoryClient(props: {
  grouped: DirectoryGroup[];
  topCategories: DirectoryCategory[];
  initialSelectedNumber: number | null;
  initialDepartmentSlug: string | null;
  imageBaseUrl: string;
}) {
  return (
    <Suspense fallback={<div className="parcel">Loading categories…</div>}>
      <CategoriesDirectoryInner {...props} />
    </Suspense>
  );
}
