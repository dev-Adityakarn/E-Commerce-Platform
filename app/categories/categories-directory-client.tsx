"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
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
  categories: DirectoryCategory[];
};

export function CategoriesDirectoryClient({
  grouped,
  topCategories,
  initialSelectedNumber,
  imageBaseUrl,
}: {
  grouped: DirectoryGroup[];
  topCategories: DirectoryCategory[];
  initialSelectedNumber: number | null;
  imageBaseUrl: string;
}) {
  const defaultSelected = useMemo(() => {
    if (initialSelectedNumber) {
      const found = topCategories.find(
        (c) => c.category_number === initialSelectedNumber,
      );
      if (found) return found.id;
    }
    return topCategories[0]?.id || "";
  }, [initialSelectedNumber, topCategories]);

  const [selectedId, setSelectedId] = useState(defaultSelected);

  const selected = useMemo(
    () => topCategories.find((c) => c.id === selectedId) || topCategories[0],
    [topCategories, selectedId],
  );

  if (!selected) {
    return (
      <div className="parcel">
        <p>No visible categories yet.</p>
      </div>
    );
  }

  return (
    <div className="cat-dir-shell">
      <nav
        className="cat-dir-rail"
        aria-label="Top-level categories"
      >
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

      <section
        className="cat-dir-panel"
        aria-labelledby="cat-dir-selected-heading"
      >
        <div className="cat-dir-panel-head">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <CategoryIconBadge
              icon={selected.icon}
              alt=""
              size={24}
              imageBaseUrl={imageBaseUrl}
            />
            <h2 id="cat-dir-selected-heading" style={{ margin: 0, fontSize: 22 }}>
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
                    <Link
                      key={leaf.id}
                      href={leaf.href}
                      className="cat-dir-chip"
                    >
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
  );
}
