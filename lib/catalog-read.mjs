import { cache } from "react";
import { getInheritedFiltersForCategory } from "./admin-categories.mjs";
import {
  categoryCanonicalPath,
  productCanonicalPath,
} from "./category-slugs.mjs";
import { pool } from "./db.mjs";
import { mediaUrl, productMediaUrls } from "./media-storage.mjs";
import { searchProductsWithFacets } from "./search-engine.mjs";

const LEGACY_ART_BY_PRODUCT = {
  "field-notes": "/catalog-0.webp",
  "tara-flask": "/catalog-1.webp",
  "aangan-light": "/catalog-2.webp",
  "safar-pack": "/catalog-3.webp",
};

export function resolveProductCover(productRow, mediaRow) {
  if (mediaRow) {
    const urls = productMediaUrls(mediaRow);
    return {
      src: urls.url800,
      srcSet: urls.srcSet,
      alt: urls.alt_text || productRow.name,
    };
  }
  const legacy = LEGACY_ART_BY_PRODUCT[productRow.id];
  if (legacy) {
    return {
      src: legacy,
      srcSet: undefined,
      alt: productRow.name,
    };
  }
  return null;
}

export const getHeroProduct = cache(async () => {
  const {
    rows: [p],
  } = await pool.query(
    `SELECT p.id, p.name, p.slug, p.code,
       COALESCE((SELECT MIN(o.price_paise::bigint + o.shipping_paise) FROM variant v JOIN purchasable_offer o ON o.variant_id = v.id WHERE v.product_id = p.id), p.price_paise::bigint) AS min_paise
     FROM product p
     WHERE p.id = 'field-notes' AND p.status = 'Live'`,
  );
  if (!p) return null;
  return {
    ...p,
    href: productCanonicalPath(p.slug, p.code),
  };
});

export const getHomeCategorySections = cache(async () => {
  const [groupsRes, catsRes] = await Promise.all([
    pool.query(
      "SELECT id, name, sort_order FROM home_page_group ORDER BY sort_order ASC, name ASC",
    ),
    pool.query(
      `SELECT id, name, slug, category_number, parent, level, group_id, show_on_home, sort_order, icon, short_description
       FROM market_category
       WHERE deleted_at IS NULL AND visible = true AND level IN (1, 2)
       ORDER BY level ASC, sort_order ASC, name ASC`,
    ),
  ]);

  const subsByParent = new Map();
  const topCats = [];
  for (const row of catsRes.rows) {
    if (row.level === 1 && row.show_on_home) {
      topCats.push(row);
    } else if (row.level === 2 && row.parent) {
      const list = subsByParent.get(row.parent) || [];
      list.push({
        id: row.id,
        name: row.name,
        slug: row.slug,
        category_number: row.category_number,
        href: categoryCanonicalPath(row.slug, row.category_number),
      });
      subsByParent.set(row.parent, list);
    }
  }

  const sections = [];
  for (const group of groupsRes.rows) {
    const items = topCats
      .filter((c) => c.group_id === group.id)
      .map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        category_number: c.category_number,
        icon: c.icon,
        href: categoryCanonicalPath(c.slug, c.category_number),
        subcategories: (subsByParent.get(c.id) || []).slice(0, 4),
      }));
    if (items.length > 0) {
      sections.push({
        id: group.id,
        name: group.name,
        categories: items,
      });
    }
  }

  const ungrouped = topCats
    .filter((c) => !c.group_id || !groupsRes.rows.some((g) => g.id === c.group_id))
    .map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      category_number: c.category_number,
      icon: c.icon,
      href: categoryCanonicalPath(c.slug, c.category_number),
      subcategories: (subsByParent.get(c.id) || []).slice(0, 4),
    }));
  if (ungrouped.length > 0) {
    sections.push({
      id: "other",
      name: "More Categories",
      categories: ungrouped,
    });
  }

  return sections;
});

export const getFooterCategories = cache(async () => {
  const { rows } = await pool.query(
    `SELECT id, name, slug, category_number
     FROM market_category
     WHERE deleted_at IS NULL AND visible = true AND level = 1 AND show_on_home = true
     ORDER BY sort_order ASC, name ASC
     LIMIT 6`,
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    href: categoryCanonicalPath(r.slug, r.category_number),
  }));
});

export const getCategoriesDirectory = cache(async () => {
  const [groupsRes, catsRes] = await Promise.all([
    pool.query(
      "SELECT id, name, sort_order FROM home_page_group ORDER BY sort_order ASC, name ASC",
    ),
    pool.query(
      `SELECT id, name, slug, category_number, parent, level, group_id, sort_order, icon, short_description, related_category_ids
       FROM market_category
       WHERE deleted_at IS NULL AND visible = true
       ORDER BY level ASC, sort_order ASC, name ASC`,
    ),
  ]);

  const byId = new Map();
  for (const r of catsRes.rows) {
    byId.set(r.id, {
      ...r,
      href: categoryCanonicalPath(r.slug, r.category_number),
      children: [],
    });
  }

  const topCategories = [];
  for (const cat of byId.values()) {
    if (cat.parent && byId.has(cat.parent)) {
      byId.get(cat.parent).children.push(cat);
    } else if (cat.level === 1) {
      topCategories.push(cat);
    }
  }

  for (const top of topCategories) {
    top.relatedCategories = (top.related_category_ids || [])
      .map((rid) => byId.get(rid))
      .filter(Boolean)
      .map((rel) => ({
        id: rel.id,
        name: rel.name,
        href: rel.href,
      }));
  }

  const groupMap = new Map(groupsRes.rows.map((g) => [g.id, { ...g, categories: [] }]));
  const other = [];
  for (const top of topCategories) {
    if (top.group_id && groupMap.has(top.group_id)) {
      groupMap.get(top.group_id).categories.push(top);
    } else {
      other.push(top);
    }
  }

  const grouped = Array.from(groupMap.values()).filter((g) => g.categories.length > 0);
  if (other.length > 0) {
    grouped.push({ id: "other", name: "Other", sort_order: 9999, categories: other });
  }

  return { grouped, topCategories };
});

export async function findVisibleAncestorPath(clientOrPool, startParentId) {
  if (!startParentId) return "/";
  const { rows } = await clientOrPool.query(
    `WITH RECURSIVE anc AS (
       SELECT id, parent, slug, category_number, level, visible, deleted_at
       FROM market_category WHERE id = $1
       UNION ALL
       SELECT c.id, c.parent, c.slug, c.category_number, c.level, c.visible, c.deleted_at
       FROM market_category c JOIN anc a ON c.id = a.parent
     )
     SELECT slug, category_number, visible, deleted_at
     FROM anc
     ORDER BY level ASC`,
    [startParentId],
  );
  let lastVisible = null;
  for (const r of rows) {
    if (!r.visible || r.deleted_at) break;
    lastVisible = r;
  }
  return lastVisible
    ? categoryCanonicalPath(lastVisible.slug, lastVisible.category_number)
    : "/";
}

export async function isCategoryChainVisible(clientOrPool, categoryId) {
  const { rows } = await clientOrPool.query(
    `WITH RECURSIVE anc AS (
       SELECT id, parent, visible, deleted_at FROM market_category WHERE id = $1
       UNION ALL
       SELECT c.id, c.parent, c.visible, c.deleted_at FROM market_category c JOIN anc a ON c.id = a.parent
     )
     SELECT BOOL_AND(visible AND deleted_at IS NULL) AS all_visible FROM anc`,
    [categoryId],
  );
  return Boolean(rows[0]?.all_visible);
}

/**
 * @param {number} categoryNumber
 * @param {{ page?: number; pageSize?: number; sort?: string; brands?: string[]; origins?: string[]; priceMin?: number | null; priceMax?: number | null; inStockOnly?: boolean; dynamicSpecs?: Record<string, unknown> }} [opts]
 */
export async function getCategoryPageData(
  categoryNumber,
  {
    page = 1,
    pageSize = 24,
    sort = "relevance",
    brands = [],
    origins = [],
    priceMin = null,
    priceMax = null,
    inStockOnly = false,
    dynamicSpecs = {},
  } = {},
) {
  const {
    rows: [cat],
  } = await pool.query(
    `SELECT * FROM market_category WHERE category_number = $1`,
    [categoryNumber],
  );
  if (!cat) return { status: "not_found" };
  if (cat.deleted_at || !cat.visible || !(await isCategoryChainVisible(pool, cat.id))) {
    const redirectTo = await findVisibleAncestorPath(pool, cat.parent);
    return { status: "redirect", target: redirectTo };
  }

  const client = await pool.connect();
  let inheritedFilters = [];
  try {
    inheritedFilters = await getInheritedFiltersForCategory(client, cat.id);
  } finally {
    client.release();
  }
  const filterableDefs = inheritedFilters.filter((f) => f.filterable !== false);

  const [ancRes, childrenRes, siblingsRes, relatedRes] = await Promise.all([
    pool.query(
      `WITH RECURSIVE anc AS (
         SELECT id, name, slug, category_number, parent, level, visible, deleted_at
         FROM market_category WHERE id = $1
         UNION ALL
         SELECT c.id, c.name, c.slug, c.category_number, c.parent, c.level, c.visible, c.deleted_at
         FROM market_category c JOIN anc a ON c.id = a.parent
       )
       SELECT id, name, slug, category_number, level
       FROM anc WHERE deleted_at IS NULL AND visible = true
       ORDER BY level ASC`,
      [cat.id],
    ),
    pool.query(
      `SELECT id, name, slug, category_number, short_description, icon
       FROM market_category
       WHERE parent = $1 AND deleted_at IS NULL AND visible = true
       ORDER BY sort_order ASC, name ASC`,
      [cat.id],
    ),
    pool.query(
      `SELECT id, name, slug, category_number
       FROM market_category
       WHERE parent IS NOT DISTINCT FROM $1 AND id <> $2 AND deleted_at IS NULL AND visible = true
       ORDER BY sort_order ASC, name ASC
       LIMIT 10`,
      [cat.parent, cat.id],
    ),
    cat.related_category_ids?.length
      ? pool.query(
          `SELECT id, name, slug, category_number
           FROM market_category
           WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL AND visible = true`,
          [cat.related_category_ids],
        )
      : Promise.resolve({ rows: [] }),
  ]);

  const descRes = await pool.query(
    `WITH RECURSIVE branch AS (
       SELECT id FROM market_category WHERE id = $1 AND deleted_at IS NULL AND visible = true
       UNION ALL
       SELECT c.id FROM market_category c JOIN branch b ON c.parent = b.id
       WHERE c.deleted_at IS NULL AND c.visible = true
     )
     SELECT id FROM branch`,
    [cat.id],
  );
  const branchIds = descRes.rows.map((r) => r.id);

  const [overallCountRes, searchResult] = await Promise.all([
    pool.query(
      `SELECT COUNT(DISTINCT p.id)::int AS total
       FROM product p
       LEFT JOIN market_definition md ON md.product_id = p.id
       WHERE p.status = 'Live'
         AND NOT EXISTS (SELECT 1 FROM product_redirect r WHERE r.source = p.id)
         AND (p.primary_category_id = ANY($1::uuid[])
           OR EXISTS (SELECT 1 FROM product_additional_category pac WHERE pac.product_id = p.id AND pac.category_id = ANY($1::uuid[]))
           OR md.category_id = ANY($1::uuid[]))`,
      [branchIds],
    ),
    searchProductsWithFacets({
      categoryId: cat.id,
      brands,
      origins,
      priceMin,
      priceMax,
      inStockOnly,
      dynamicSpecs,
      sort,
      page,
      pageSize,
      filterDefsOverride: filterableDefs,
    }),
  ]);

  return {
    status: "ok",
    category: {
      ...cat,
      href: categoryCanonicalPath(cat.slug, cat.category_number),
    },
    breadcrumbs: ancRes.rows.map((a) => ({
      name: a.name,
      href: categoryCanonicalPath(a.slug, a.category_number),
    })),
    children: childrenRes.rows.map((ch) => ({
      ...ch,
      href: categoryCanonicalPath(ch.slug, ch.category_number),
    })),
    siblings: siblingsRes.rows.map((sb) => ({
      ...sb,
      href: categoryCanonicalPath(sb.slug, sb.category_number),
    })),
    relatedCategories: relatedRes.rows.map((rl) => ({
      ...rl,
      href: categoryCanonicalPath(rl.slug, rl.category_number),
    })),
    filterDefs: filterableDefs,
    facets: searchResult.facets,
    products: searchResult.products,
    totalCount: searchResult.totalCount,
    totalCategoryProducts: overallCountRes.rows[0].total,
    page,
    pageSize,
  };
}

export async function searchStorefrontProducts(opts = {}) {
  return searchProductsWithFacets({
    ...opts,
    logSearchEvent: Boolean(opts?.q?.trim()),
  });
}

export const getProductByCode = cache(async (code) => {
  const {
    rows: [p],
  } = await pool.query(
    `SELECT p.*,
       b.name AS brand_table_name, b.slug AS brand_slug, b.country AS brand_country,
       c.id AS cat_id, c.name AS cat_name, c.slug AS cat_slug, c.category_number AS cat_number,
       c.parent AS cat_parent, c.visible AS cat_visible, c.deleted_at AS cat_deleted_at,
       s.name AS seller_name, s.kind AS seller_kind,
       s.business_name AS seller_business_name, s.full_address AS seller_full_address,
       s.customer_care_phone AS seller_phone, s.customer_care_email AS seller_email,
       s.website AS seller_website, s.gstin AS seller_gstin, s.msme_number AS seller_msme,
       md.attrs AS legacy_attrs,
       nb.format AS nb_format, nb.pages AS nb_pages
     FROM product p
     LEFT JOIN brand b ON b.id = p.brand_id
     LEFT JOIN market_category c ON c.id = p.primary_category_id
     LEFT JOIN seller s ON s.id = p.seller_id
     LEFT JOIN market_definition md ON md.product_id = p.id
     LEFT JOIN notebook_attributes nb ON nb.product_id = p.id
     WHERE p.code = $1`,
    [code],
  );
  if (!p) return { status: "not_found" };

  if (p.status === "Archived") {
    const target =
      p.cat_id && p.cat_visible && !p.cat_deleted_at
        ? categoryCanonicalPath(p.cat_slug, p.cat_number)
        : await findVisibleAncestorPath(pool, p.cat_parent);
    return { status: "redirect", target };
  }

  if (p.status !== "Live") {
    return { status: "not_found" };
  }

  const [inheritedFilters, ancRes, mediaRes, offersRes, priorRes, simRes] = await Promise.all([
    p.cat_id ? getInheritedFiltersForCategory(pool, p.cat_id) : Promise.resolve([]),
    p.cat_id
      ? pool.query(
          `WITH RECURSIVE anc AS (
             SELECT id, name, slug, category_number, parent, level, visible, deleted_at
             FROM market_category WHERE id = $1
             UNION ALL
             SELECT c.id, c.name, c.slug, c.category_number, c.parent, c.level, c.visible, c.deleted_at
             FROM market_category c JOIN anc a ON c.id = a.parent
           )
           SELECT id, name, slug, category_number, level
           FROM anc WHERE deleted_at IS NULL AND visible = true
           ORDER BY level ASC`,
          [p.cat_id],
        )
      : Promise.resolve({ rows: [] }),
    pool.query(
      "SELECT * FROM product_media WHERE product_id = $1 ORDER BY sort_order ASC",
      [p.id],
    ),
    pool.query(
      `SELECT o.id, v.id AS variant, v.colour, v.capacity_ml, s.name AS seller, s.kind,
         o.price_paise, o.shipping_paise, o.eta_min, o.eta_max,
         (SELECT COALESCE(sum(quantity), 0)::int FROM stock WHERE offer_id = o.id) AS units
       FROM purchasable_offer o
       JOIN variant v ON v.id = o.variant_id
       JOIN seller s ON s.id = o.seller_id
       WHERE v.product_id = $1
       ORDER BY v.colour, (SELECT COALESCE(sum(quantity), 0) > 0 FROM stock WHERE offer_id = o.id) DESC, o.price_paise::bigint + o.shipping_paise, s.name`,
      [p.id],
    ),
    pool.query(
      `SELECT MIN(h.price_paise)::int AS prior_lowest_paise
       FROM product_price_history h
       WHERE h.product_id = $1
         AND h.recorded_at >= now() - interval '30 days'
         AND h.price_paise > COALESCE($2::int, 0)`,
      [p.id, p.price_paise || 0],
    ),
    p.primary_category_id
      ? pool.query(
          `SELECT p.id, p.name, p.brand, b.name AS brand_table_name, p.slug, p.code, p.price_paise, p.specs,
             COALESCE((SELECT MIN(o.price_paise::bigint + o.shipping_paise) FROM variant v JOIN purchasable_offer o ON o.variant_id = v.id WHERE v.product_id = p.id), p.price_paise::bigint) AS effective_price,
             (
               SELECT row_to_json(m) FROM (
                 SELECT id, key_400, key_800, key_1600, alt_text, is_placeholder
                 FROM product_media pm WHERE pm.product_id = p.id ORDER BY pm.sort_order ASC LIMIT 1
               ) m
             ) AS cover_media
           FROM product p
           LEFT JOIN brand b ON b.id = p.brand_id
           WHERE p.id <> $1
             AND p.status = 'Live'
             AND p.primary_category_id = $2
           ORDER BY
             CASE WHEN COALESCE((SELECT SUM(st.quantity)::int FROM variant v JOIN purchasable_offer o ON o.variant_id = v.id JOIN stock st ON st.offer_id = o.id WHERE v.product_id = p.id), p.stock_qty) > 0 THEN 0 ELSE 1 END,
             p.updated_at DESC
           LIMIT 6`,
          [p.id, p.primary_category_id],
        )
      : Promise.resolve({ rows: [] }),
  ]);

  const photos =
    mediaRes.rows.length > 0
      ? mediaRes.rows.map((m) => productMediaUrls(m))
      : LEGACY_ART_BY_PRODUCT[p.id]
        ? [
            {
              id: "legacy",
              url400: LEGACY_ART_BY_PRODUCT[p.id],
              url800: LEGACY_ART_BY_PRODUCT[p.id],
              url1600: LEGACY_ART_BY_PRODUCT[p.id],
              srcSet: undefined,
              alt_text: p.name,
              is_placeholder: false,
            },
          ]
        : [];

  const totalOfferUnits = offersRes.rows.reduce((sum, o) => sum + Number(o.units || 0), 0);
  const availableStock = offersRes.rows.length > 0 ? totalOfferUnits : Number(p.stock_qty || 0);
  const inStock = availableStock > 0;

  const relatedProducts = simRes.rows.map((r) => ({
    ...r,
    brand: r.brand_table_name || r.brand || "",
    href: productCanonicalPath(r.slug, r.code),
    cover: resolveProductCover(r, r.cover_media),
    price_paise: Number(r.effective_price ?? r.price_paise ?? 0),
  }));

  const mergedSpecs = {
    ...(p.legacy_attrs && typeof p.legacy_attrs === "object" ? p.legacy_attrs : {}),
    ...(p.specs && typeof p.specs === "object" ? p.specs : {}),
  };

  const keySpecs = [];
  const groupedSpecs = {
    General: [],
    Electrical: [],
    Physical: [],
    Certifications: [],
  };
  const usedSpecKeys = new Set();

  for (const f of inheritedFilters) {
    if (f.name.toLowerCase() === "brand") continue;
    const val = mergedSpecs[f.name];
    if (val === undefined || val === null || val === "") continue;
    usedSpecKeys.add(f.name);
    const valText =
      typeof val === "boolean"
        ? val
          ? "Yes"
          : "No"
        : Array.isArray(val)
          ? val.join(", ")
          : String(val);
    const formatted = f.unit && typeof val !== "boolean" ? `${valText} ${f.unit}` : valText;
    const groupKey = f.spec_group && groupedSpecs[f.spec_group] ? f.spec_group : "General";
    groupedSpecs[groupKey].push({ name: f.name, value: formatted });
    if (f.key_spec && keySpecs.length < 5) {
      keySpecs.push({ name: f.name, value: formatted });
    }
  }
  for (const [k, v] of Object.entries(mergedSpecs)) {
    if (usedSpecKeys.has(k) || v === null || v === undefined || v === "") continue;
    const valText = Array.isArray(v) ? v.join(", ") : String(v);
    groupedSpecs.General.push({ name: k, value: valText });
  }

  const effectiveLowestPaise =
    offersRes.rows.length > 0
      ? Math.min(...offersRes.rows.map((o) => Number(o.price_paise) + Number(o.shipping_paise || 0)))
      : Number(p.price_paise || 0);
  const priorLowestPaise = priorRes.rows[0]?.prior_lowest_paise
    ? Number(priorRes.rows[0].prior_lowest_paise)
    : null;
  const discountPercent =
    priorLowestPaise && effectiveLowestPaise > 0 && effectiveLowestPaise < priorLowestPaise
      ? Math.round(((priorLowestPaise - effectiveLowestPaise) / priorLowestPaise) * 100)
      : 0;

  return {
    status: "ok",
    product: {
      ...p,
      brand: p.brand_table_name || p.brand || "",
      href: productCanonicalPath(p.slug, p.code),
      specs: mergedSpecs,
      groupedSpecs,
      keySpecs,
      datasheet_url: p.datasheet_key ? mediaUrl(p.datasheet_key) : null,
      available_stock: availableStock,
      in_stock: inStock,
      prior_price_paise: discountPercent > 0 ? priorLowestPaise : null,
      discount_percent: discountPercent,
    },
    breadcrumbs: ancRes.rows.map((a) => ({
      name: a.name,
      href: categoryCanonicalPath(a.slug, a.category_number),
    })),
    photos,
    offers: offersRes.rows,
    similarProducts: relatedProducts.filter((r) => Number(r.price_paise) >= 0),
    relatedProducts,
  };
});

function buildBannerSrcSet(prefix, widths) {
  if (!prefix || !Array.isArray(widths) || !widths.length) return { src: "", srcSet: "" };
  const sorted = [...widths].sort((a, b) => a - b);
  const srcSet = sorted.map((w) => `${mediaUrl(`${prefix}/w${w}.webp`)} ${w}w`).join(", ");
  const defaultW = sorted.find((w) => w >= 1200) || sorted[sorted.length - 1];
  return {
    src: mediaUrl(`${prefix}/w${defaultW}.webp`),
    srcSet,
  };
}

export async function getHomeMerchandisingData() {
  const [stripRes, bannerRes] = await Promise.all([
    pool.query(
      `SELECT s.id, s.label, COALESCE(NULLIF(s.icon, ''), c.icon) AS icon,
              c.slug, c.category_number
       FROM home_category_strip s
       JOIN market_category c ON c.id = s.category_id
       WHERE s.visible = true
         AND c.visible = true
         AND c.deleted_at IS NULL
       ORDER BY s.sort_order ASC, s.created_at ASC`,
    ),
    pool.query(
      `SELECT id, slide_type, alt_text, link_url,
              desktop_image_prefix, desktop_widths,
              mobile_image_prefix, mobile_widths,
              sponsored,
              right_alt_text, right_link_url,
              right_image_prefix, right_widths,
              right_sponsored, mobile_is_legacy_2_1
       FROM home_banner
       WHERE visible = true
         AND (starts_at IS NULL OR starts_at <= now())
         AND (ends_at IS NULL OR ends_at > now())
       ORDER BY sort_order ASC, created_at ASC`,
    ),
  ]);

  const stripItems = stripRes.rows.map((r) => ({
    id: r.id,
    label: r.label,
    icon: r.icon || "Folder",
    href: categoryCanonicalPath(r.slug, r.category_number),
  }));

  const carouselSlides = bannerRes.rows.slice(0, 8).map((b) => {
    const desk = buildBannerSrcSet(b.desktop_image_prefix, b.desktop_widths);
    const mob = b.mobile_image_prefix
      ? buildBannerSrcSet(b.mobile_image_prefix, b.mobile_widths)
      : desk;
    const right = b.right_image_prefix
      ? buildBannerSrcSet(b.right_image_prefix, b.right_widths)
      : { src: "", srcSet: "" };
    return {
      id: b.id,
      slide_type: b.slide_type === "pair" ? "pair" : "big",
      alt_text: b.alt_text,
      link_url: b.link_url || null,
      sponsored: Boolean(b.sponsored),
      desktopSrc: desk.src,
      desktopSrcSet: desk.srcSet,
      mobileSrc: mob.src,
      mobileSrcSet: mob.srcSet,
      mobile_is_legacy_2_1: Boolean(b.mobile_is_legacy_2_1),
      right_alt_text: b.right_alt_text || "",
      right_link_url: b.right_link_url || null,
      rightSrc: right.src,
      rightSrcSet: right.srcSet,
      right_sponsored: Boolean(b.right_sponsored),
    };
  });

  return { stripItems, carouselSlides };
}

