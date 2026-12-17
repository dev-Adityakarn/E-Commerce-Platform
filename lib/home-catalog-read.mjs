import { cache } from "react";
import { pool } from "./db.mjs";
import { resolveProductCover } from "./catalog-read.mjs";
import { productCanonicalPath } from "./slug-utils.mjs";

function extractKeySpecs(specsJson) {
  if (!specsJson || typeof specsJson !== "object" || Array.isArray(specsJson)) {
    return [];
  }
  const out = [];
  for (const [k, v] of Object.entries(specsJson)) {
    if (out.length >= 2) break;
    if (v === null || v === undefined || v === "") continue;
    const valStr = Array.isArray(v) ? v.slice(0, 2).join(", ") : String(v);
    if (!valStr.trim()) continue;
    const label = k.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
    out.push({ label, value: valStr.trim() });
  }
  return out;
}

/**
 * Reads all currently Live products with real lowest-delivered offer,
 * variant count, stock count, MOQ, approved brand, and cover image metadata.
 * Read-only query against PostgreSQL; never fabricates products or prices.
 */
export const getHomeLiveCatalogProducts = cache(async () => {
  try {
    const res = await pool.query(`
      SELECT
        p.id,
        p.name,
        p.slug,
        p.code,
        p.description,
        p.brand,
        p.brand_id,
        p.mrp_paise,
        p.price_paise AS base_price_paise,
        p.stock_qty,
        p.moq,
        p.specs,
        p.primary_category_id,
        c.name AS cat_name,
        c.slug AS cat_slug,
        c.category_number,
        hg.id AS group_id,
        hg.name AS group_name,
        b.name AS brand_table_name,
        b.slug AS brand_slug,
        b.status AS brand_status,
        (SELECT COUNT(*)::int FROM variant v2 WHERE v2.product_id = p.id) AS variant_count,
        best_offer.offer_id AS default_offer_id,
        best_offer.delivered_paise,
        pm.key_400,
        pm.key_800,
        pm.key_1600,
        pm.alt_text AS media_alt,
        pm.is_placeholder
      FROM product p
      LEFT JOIN market_category c ON c.id = p.primary_category_id AND c.deleted_at IS NULL
      LEFT JOIN market_category top_c
        ON top_c.id = COALESCE(c.parent, c.id) AND top_c.deleted_at IS NULL
      LEFT JOIN home_page_group hg ON hg.id = COALESCE(c.group_id, top_c.group_id)
      LEFT JOIN brand b ON b.id = p.brand_id
      LEFT JOIN LATERAL (
        SELECT
          o.id AS offer_id,
          (o.price_paise + COALESCE(o.shipping_paise, 0)) AS delivered_paise
        FROM variant v
        JOIN offer o ON o.variant_id = v.id
        WHERE v.product_id = p.id
        ORDER BY (o.price_paise + COALESCE(o.shipping_paise, 0)) ASC, o.id ASC
        LIMIT 1
      ) best_offer ON true
      LEFT JOIN LATERAL (
        SELECT pm.key_400, pm.key_800, pm.key_1600, pm.alt_text, pm.is_placeholder
        FROM product_media pm
        WHERE pm.product_id = p.id
        ORDER BY pm.is_placeholder ASC, pm.sort_order ASC
        LIMIT 1
      ) pm ON true
      WHERE p.status = 'Live'
      ORDER BY p.updated_at DESC NULLS LAST, p.id ASC
    `);

    return res.rows.map((row) => {
      const pricePaise = Number(row.delivered_paise || row.base_price_paise || 0);
      const mrpPaise =
        typeof row.mrp_paise === "number" && row.mrp_paise > pricePaise ? row.mrp_paise : null;
      const stockQty = typeof row.stock_qty === "number" ? row.stock_qty : 0;
      const hasMediaRow = Boolean(row.key_400 || row.key_800 || row.key_1600);
      const rawCover = resolveProductCover(
        row,
        hasMediaRow
          ? {
              key_400: row.key_400,
              key_800: row.key_800,
              key_1600: row.key_1600,
              alt_text: row.media_alt,
              is_placeholder: row.is_placeholder,
            }
          : null,
      );
      const cover = rawCover
        ? {
            ...rawCover,
            srcSet: rawCover.srcSet
              ? rawCover.srcSet
                  .split(",")
                  .map((s) => s.trim())
                  .filter((part) => /^\S+\s+\d+[wx]$/.test(part))
                  .join(", ") || undefined
              : undefined,
          }
        : null;

      const resolvedBrand =
        row.brand_status === "Approved" && row.brand_table_name
          ? row.brand_table_name
          : row.brand || null;

      return {
        id: row.id,
        name: row.name,
        brand: resolvedBrand,
        brandSlug: row.brand_status === "Approved" ? row.brand_slug : null,
        slug: row.slug,
        code: row.code,
        href: productCanonicalPath(row.slug || "product", row.code),
        description: row.description || "",
        price_paise: pricePaise,
        mrp_paise: mrpPaise,
        prior_price_paise: null,
        discount_percent: 0,
        in_stock: stockQty > 0 && Boolean(row.default_offer_id),
        cover,
        key_specs: extractKeySpecs(row.specs),
        default_offer_id: row.default_offer_id || null,
        variant_count: Number(row.variant_count || 1),
        moq: Math.max(1, Number(row.moq || 1)),
        stock_qty: stockQty,
        category_id: row.primary_category_id || null,
        category_name: row.cat_name || null,
        category_slug: row.cat_slug || null,
        category_number: row.category_number || null,
        group_id: row.group_id || null,
        group_name: row.group_name || null,
      };
    });
  } catch (err) {
    console.error("getHomeLiveCatalogProducts error:", err);
    return [];
  }
});

/**
 * Approved brands that currently have >= 1 Live product in PostgreSQL.
 */
export const getHomeLiveBrands = cache(async () => {
  try {
    const res = await pool.query(`
      SELECT
        b.id,
        b.name,
        b.slug,
        COUNT(p.id)::int AS live_count,
        MIN(c.name) AS sample_category_name
      FROM brand b
      JOIN product p ON p.brand_id = b.id AND p.status = 'Live'
      LEFT JOIN market_category c ON c.id = p.primary_category_id AND c.deleted_at IS NULL
      WHERE b.status = 'Approved'
      GROUP BY b.id, b.name, b.slug
      HAVING COUNT(p.id) > 0
      ORDER BY COUNT(p.id) DESC, b.name ASC
      LIMIT 12
    `);

    return res.rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      liveCount: Number(r.live_count || 0),
      sampleCategoryName: r.sample_category_name || "Catalog",
      href: `/search?brand=${encodeURIComponent(r.slug)}`,
    }));
  } catch (err) {
    console.error("getHomeLiveBrands error:", err);
    return [];
  }
});

/**
 * Hydrates search/category cards with real offer/variant/MOQ/brand metadata
 * so shared ProductCard quick-add and multi-option badges stay consistent.
 */
export async function enrichCardsWithOfferMeta(cards) {
  if (!Array.isArray(cards) || cards.length === 0) return [];
  const ids = Array.from(new Set(cards.map((c) => c?.id).filter(Boolean)));
  if (ids.length === 0) return cards;

  try {
    const res = await pool.query(
      `
      SELECT
        p.id,
        p.stock_qty,
        p.moq,
        COALESCE(b.name, p.brand) AS resolved_brand,
        (SELECT COUNT(*)::int FROM variant v2 WHERE v2.product_id = p.id) AS variant_count,
        best_offer.offer_id AS default_offer_id
      FROM product p
      LEFT JOIN brand b ON b.id = p.brand_id AND b.status = 'Approved'
      LEFT JOIN LATERAL (
        SELECT o.id AS offer_id
        FROM variant v
        JOIN offer o ON o.variant_id = v.id
        WHERE v.product_id = p.id
        ORDER BY (o.price_paise + COALESCE(o.shipping_paise, 0)) ASC, o.id ASC
        LIMIT 1
      ) best_offer ON true
      WHERE p.id = ANY($1::text[])
      `,
      [ids],
    );

    const byId = new Map(res.rows.map((r) => [r.id, r]));
    return cards.map((card) => {
      const meta = byId.get(card.id);
      if (!meta) return card;
      return {
        ...card,
        brand: card.brand || meta.resolved_brand || null,
        stock_qty: typeof meta.stock_qty === "number" ? meta.stock_qty : card.stock_qty,
        moq: Math.max(1, Number(meta.moq || card.moq || 1)),
        variant_count: Number(meta.variant_count || card.variant_count || 1),
        default_offer_id: meta.default_offer_id || card.default_offer_id || null,
      };
    });
  } catch (err) {
    console.error("enrichCardsWithOfferMeta error:", err);
    return cards;
  }
}
