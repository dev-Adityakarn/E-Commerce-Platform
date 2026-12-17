import React from "react";
import { SectionHeader } from "./ui/section-header";
import { CategoryTile } from "./category-tile";
import type { ShopCategoryTileItem } from "../lib/home-merchandising";

export function HomeShopByCategory({
  tiles,
}: {
  tiles: ShopCategoryTileItem[];
}) {
  if (!tiles || tiles.length === 0) return null;

  return (
    <section
      id="home-cats"
      className="home-cats fs-home-section fs-cat-tiles-section"
      aria-labelledby="home-cats-heading"
    >
      <SectionHeader id="home-cats-heading" title="Shop by category" />
      <div className="fs-cat-tiles-grid">
        {tiles.slice(0, 19).map((tile) => (
          <div key={tile.id} className="fs-cat-tile-slot fs-cat-tile-cat">
            <CategoryTile
              name={tile.name}
              displayName={tile.displayName}
              href={tile.href}
              icon={tile.icon}
              iconSize={24}
            />
          </div>
        ))}
        <div className="fs-cat-tile-slot fs-cat-tile-see-all">
          <CategoryTile
            name="See all"
            displayName="See all"
            href="/categories"
            icon="LayoutGrid"
            iconSize={24}
            variant="see-all"
          />
        </div>
      </div>
    </section>
  );
}
