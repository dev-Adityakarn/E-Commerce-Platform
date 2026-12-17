import type { MetadataRoute } from "next";
import {
  categoryCanonicalPath,
  productCanonicalPath,
} from "../lib/category-slugs.mjs";
import { pool } from "../lib/db.mjs";
import { siteUrl } from "../lib/seo";
import { isIndexingEnabled } from "../lib/site-config.mjs";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!isIndexingEnabled()) {
    return [];
  }

  const [catRes, prodRes] = await Promise.all([
    pool.query(`
      WITH RECURSIVE cat_branch AS (
        SELECT id AS root_id, id AS desc_id
        FROM market_category
        WHERE deleted_at IS NULL AND visible = true
        UNION ALL
        SELECT cb.root_id, ch.id AS desc_id
        FROM cat_branch cb
        JOIN market_category ch ON ch.parent = cb.desc_id
        WHERE ch.deleted_at IS NULL AND ch.visible = true
      )
      SELECT DISTINCT c.slug, c.category_number
      FROM market_category c
      JOIN cat_branch cb ON cb.root_id = c.id
      JOIN product p ON (
        p.primary_category_id = cb.desc_id
        OR EXISTS (SELECT 1 FROM product_additional_category pac WHERE pac.product_id = p.id AND pac.category_id = cb.desc_id)
      )
      WHERE c.deleted_at IS NULL
        AND c.visible = true
        AND NOT EXISTS (
          WITH RECURSIVE anc AS (
            SELECT id, parent, visible, deleted_at FROM market_category WHERE id = c.id
            UNION ALL
            SELECT p.id, p.parent, p.visible, p.deleted_at FROM market_category p JOIN anc a ON p.id = a.parent
          )
          SELECT 1 FROM anc WHERE NOT visible OR deleted_at IS NOT NULL
        )
        AND p.status = 'Live'
        AND NOT EXISTS (SELECT 1 FROM product_redirect r WHERE r.source = p.id)
      ORDER BY c.category_number ASC
    `),
    pool.query(`
      SELECT slug, code
      FROM product
      WHERE status = 'Live'
        AND slug IS NOT NULL
        AND code IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM product_redirect r WHERE r.source = product.id)
      ORDER BY code ASC
    `),
  ]);

  return [
    { url: siteUrl("/") },
    { url: siteUrl("/categories") },
    ...catRes.rows.map((c) => ({
      url: siteUrl(categoryCanonicalPath(c.slug, c.category_number)),
    })),
    ...prodRes.rows.map((p) => ({
      url: siteUrl(productCanonicalPath(p.slug, p.code)),
    })),
  ];
}
