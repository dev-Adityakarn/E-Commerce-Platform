import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getInheritedFiltersForCategory } from "./admin-categories.mjs";
import {
  buildProductSlug,
  generateProductCode,
  isValidProductCode,
  slugifyCategoryName,
} from "./category-slugs.mjs";
import { pool, requireDemo } from "./db.mjs";
import { deleteMediaKeys, mediaUrl, productMediaUrls } from "./media-storage.mjs";
import {
  ensureSellerProfileForAccount,
  getSellerComplianceMissingFields,
  logAdminActivity,
  PERMISSIONS,
} from "./rbac.mjs";
import { sanitizeRichHtml, stripHtmlToText } from "./sanitize.mjs";
import { invalidateSearchCaches, refreshProductSearchIndex } from "./search-engine.mjs";

export const PRODUCT_STATUSES = [
  "Draft",
  "Pending review",
  "Live",
  "Rejected",
  "Archived",
];

const MediaItemSchema = z.object({
  key_400: z.string().trim().min(1).max(300),
  key_800: z.string().trim().min(1).max(300),
  key_1600: z.string().trim().min(1).max(300),
  alt_text: z.string().trim().max(240).default(""),
  width: z.coerce.number().int().positive().optional().nullable(),
  height: z.coerce.number().int().positive().optional().nullable(),
  is_placeholder: z.boolean().default(false),
});

export const ProductUpsertSchema = z.object({
  name: z.string().trim().min(2, "Product title is required").max(220),
  brand: z.string().trim().max(120).optional().nullable(),
  brand_id: z.string().uuid().optional().nullable(),
  mpn: z.string().trim().max(100).optional().nullable(),
  gtin: z.string().trim().max(40).optional().nullable(),
  slug: z.string().trim().max(100).optional().nullable(),
  reserved_code: z.string().trim().max(16).optional().nullable(),
  seller_id: z.string().trim().max(80).optional().nullable(),
  primary_category_id: z.string().uuid("Select a leaf primary category"),
  additional_category_ids: z.array(z.string().uuid()).default([]),
  key_features: z.array(z.string().trim().max(280)).max(10).default([]),
  description_html: z.string().max(150000).default(""),
  mrp_rupees: z.coerce.number().positive().max(10000000).optional().nullable(),
  price_rupees: z.coerce.number().positive().max(10000000).optional().nullable(),
  stock_qty: z.coerce.number().int().min(0).max(1000000).default(0),
  moq: z.coerce.number().int().min(1).max(10000).default(1),
  sku: z.string().trim().max(80).optional().nullable(),
  specs: z.record(z.string(), z.unknown()).default({}),
  in_the_box: z.string().trim().max(1000).optional().nullable(),
  warranty_period: z.string().trim().max(160).optional().nullable(),
  warranty_terms: z.string().trim().max(1000).optional().nullable(),
  return_policy: z.string().trim().max(1000).optional().nullable(),
  delivery_info: z.string().trim().max(1000).optional().nullable(),
  generic_name: z.string().trim().max(160).optional().nullable(),
  manufacturer_name: z.string().trim().max(200).optional().nullable(),
  manufacturer_address: z.string().trim().max(400).optional().nullable(),
  packer_importer_name: z.string().trim().max(200).optional().nullable(),
  packer_importer_address: z.string().trim().max(400).optional().nullable(),
  is_imported: z.boolean().default(false),
  country_of_origin: z.string().trim().max(100).optional().nullable(),
  net_quantity: z.string().trim().max(120).optional().nullable(),
  consumer_care: z.string().trim().max(400).optional().nullable(),
  mfg_month_year: z.string().trim().max(40).optional().nullable(),
  certifications: z.string().trim().max(300).optional().nullable(),
  hsn_code: z.string().trim().max(30).optional().nullable(),
  gst_rate: z.coerce.number().min(0).max(28).optional().nullable(),
  datasheet_key: z.string().trim().max(300).optional().nullable(),
  datasheet_name: z.string().trim().max(180).optional().nullable(),
  source_links: z.array(z.string().trim().max(500)).max(20).default([]),
  specs_verified: z.boolean().default(false),
  meta_title: z.string().trim().max(180).optional().nullable(),
  meta_description: z.string().trim().max(320).optional().nullable(),
  status: z.enum(["Draft", "Pending review", "Live", "Rejected", "Archived"]).default("Draft"),
  rejection_reason: z.string().trim().max(1000).optional().nullable(),
  media: z.array(MediaItemSchema).max(10, "Up to 10 images allowed per product").default([]),
});

function revalidateProductRoutes() {
  invalidateSearchCaches();
  try {
    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/categories");
    revalidatePath("/search");
    revalidatePath("/sitemap.xml");
    revalidatePath("/admin/products");
  } catch {
    // Safe outside Next request lifecycle.
  }
}

async function isLeafCategory(client, categoryId) {
  const res = await client.query(
    `SELECT 1 FROM market_category c
     WHERE c.id = $1 AND c.deleted_at IS NULL
       AND NOT EXISTS (
         SELECT 1 FROM market_category ch WHERE ch.parent = c.id AND ch.deleted_at IS NULL
       )`,
    [categoryId],
  );
  return res.rowCount > 0;
}

export function evaluatePublishChecklist(prod, mediaRows, sellerRow) {
  const missing = [];
  const realImages = (mediaRows || []).filter((m) => !m.is_placeholder);
  if (realImages.length < 1) {
    missing.push("At least 1 uploaded product image");
  }
  if (!prod?.name?.trim() || prod.name.trim().length < 2) {
    missing.push("Product title");
  }
  if (!prod?.brand_id && !prod?.brand?.trim()) {
    missing.push("Brand");
  }
  if (!prod?.price_paise || Number(prod.price_paise) <= 0) {
    missing.push("Selling price (₹)");
  }
  if (!prod?.mrp_paise || Number(prod.mrp_paise) <= 0) {
    missing.push("MRP (₹, inclusive of all taxes)");
  } else if (prod?.price_paise && Number(prod.mrp_paise) < Number(prod.price_paise)) {
    missing.push("MRP must be greater than or equal to selling price");
  }
  if (prod?.stock_qty === null || prod?.stock_qty === undefined || Number(prod.stock_qty) < 0) {
    missing.push("Stock quantity");
  }
  if (!sellerRow) {
    missing.push("Assigned seller");
  } else {
    missing.push(...getSellerComplianceMissingFields(sellerRow));
  }
  if (!prod?.country_of_origin?.trim()) {
    missing.push("Country of origin");
  }
  if (!prod?.manufacturer_name?.trim() || !prod?.manufacturer_address?.trim()) {
    missing.push("Manufacturer name and address");
  }
  if (prod?.is_imported && (!prod?.packer_importer_name?.trim() || !prod?.packer_importer_address?.trim())) {
    missing.push("Packer or importer name and address (required for imported goods)");
  }
  if (!prod?.net_quantity?.trim()) {
    missing.push("Net quantity");
  }
  if (!prod?.specs_verified) {
    missing.push("Specs verified checkbox");
  }
  return missing;
}

function normalizeAndValidateSpecs(inheritedFilters, rawSpecs) {
  const out = {};
  const src = rawSpecs && typeof rawSpecs === "object" ? rawSpecs : {};
  for (const filter of inheritedFilters) {
    const val = src[filter.name];
    if (
      val === undefined ||
      val === null ||
      val === "" ||
      (Array.isArray(val) && val.length === 0)
    ) {
      continue;
    }
    if (filter.type === "number") {
      const n = Number(val);
      if (!Number.isFinite(n)) {
        throw Object.assign(new Error(`Specification "${filter.name}" must be a number.`), {
          status: 400,
        });
      }
      out[filter.name] = n;
    } else if (filter.type === "boolean") {
      out[filter.name] = Boolean(val === true || val === "true" || val === "Yes");
    } else if (filter.type === "dropdown") {
      const str = String(val).trim();
      if (Array.isArray(filter.options) && filter.options.length > 0 && !filter.options.includes(str)) {
        throw Object.assign(
          new Error(`Specification "${filter.name}" must be one of the defined options.`),
          { status: 400 },
        );
      }
      out[filter.name] = str;
    } else if (filter.type === "multi_select") {
      const arr = Array.isArray(val)
        ? val.map((x) => String(x).trim()).filter(Boolean)
        : [String(val).trim()].filter(Boolean);
      if (Array.isArray(filter.options) && filter.options.length > 0) {
        const bad = arr.find((x) => !filter.options.includes(x));
        if (bad) {
          throw Object.assign(
            new Error(`Invalid choice "${bad}" for specification "${filter.name}".`),
            { status: 400 },
          );
        }
      }
      out[filter.name] = arr;
    } else {
      out[filter.name] = String(val).trim();
    }
  }
  // Preserve "Additional specifications" pairs cleanly
  for (const [k, v] of Object.entries(src)) {
    const cleanKey = String(k).trim();
    if (!cleanKey || cleanKey in out || v === undefined || v === null || v === "") continue;
    out[cleanKey] = typeof v === "string" ? v.trim() : v;
  }
  return out;
}

export async function listActiveSellers() {
  const { rows } = await pool.query(
    "SELECT id, name, business_name, kind, full_address, customer_care_phone, customer_care_email, website, gstin, msme_number FROM seller WHERE NOT trading_paused ORDER BY kind ASC, name ASC",
  );
  return rows;
}

export async function listAdminProducts(
  actor,
  { search = "", status = "", categoryId = "", sellerId = "", page = 1, pageSize = 20 } = {},
) {
  const canAll =
    actor.has(PERMISSIONS.MANAGE_ALL_PRODUCTS) || actor.has(PERMISSIONS.APPROVE_PRODUCTS);
  const offset = (Math.max(1, page) - 1) * pageSize;

  const params = [];
  const where = ["1=1"];

  if (!canAll) {
    params.push(actor.account.seller_id || "__none__", actor.account.id);
    where.push(`(p.seller_id = $${params.length - 1} OR p.created_by = $${params.length})`);
  } else if (sellerId && sellerId.trim()) {
    params.push(sellerId.trim());
    where.push(`p.seller_id = $${params.length}`);
  }
  const normalizedStatus = status === "Needs review" ? "Pending review" : status;
  if (normalizedStatus && PRODUCT_STATUSES.includes(normalizedStatus)) {
    params.push(normalizedStatus);
    where.push(`p.status = $${params.length}`);
  }
  if (categoryId) {
    params.push(categoryId);
    where.push(
      `(p.primary_category_id = $${params.length} OR EXISTS (SELECT 1 FROM product_additional_category pac WHERE pac.product_id = p.id AND pac.category_id = $${params.length}))`,
    );
  }
  if (search && search.trim()) {
    params.push(`%${search.trim().toLowerCase()}%`);
    where.push(
      `(lower(p.name) LIKE $${params.length} OR lower(COALESCE(p.brand,'')) LIKE $${params.length} OR lower(COALESCE(p.mpn,'')) LIKE $${params.length} OR lower(COALESCE(p.code,'')) LIKE $${params.length} OR lower(COALESCE(p.sku,'')) LIKE $${params.length})`,
    );
  }

  const whereSql = where.join(" AND ");
  const countRes = await pool.query(
    `SELECT COUNT(*)::int AS total FROM product p WHERE ${whereSql}`,
    params,
  );

  params.push(pageSize, offset);
  const { rows } = await pool.query(
    `SELECT
       p.id, p.name, p.brand, p.brand_id, p.mpn, p.slug, p.code, p.status, p.rejection_reason,
       p.price_paise, p.mrp_paise, p.stock_qty, p.sku, p.country_of_origin,
       p.manufacturer_name, p.manufacturer_address, p.packer_importer_name, p.packer_importer_address,
       p.is_imported, p.net_quantity, p.specs_verified,
       p.primary_category_id, c.name AS category_name, c.category_number,
       s.id AS seller_id, s.name AS seller_name, s.business_name AS seller_business_name,
       s.full_address AS seller_address, s.customer_care_phone AS seller_phone,
       s.customer_care_email AS seller_email, s.gstin AS seller_gstin, s.msme_number AS seller_msme,
       p.updated_at,
       (SELECT COUNT(*)::int FROM product_media pm WHERE pm.product_id = p.id AND NOT pm.is_placeholder) AS real_media_count,
       (
         SELECT row_to_json(m) FROM (
           SELECT id, key_400, key_800, key_1600, alt_text, is_placeholder
           FROM product_media pm WHERE pm.product_id = p.id ORDER BY pm.sort_order ASC LIMIT 1
         ) m
       ) AS cover_media
     FROM product p
     LEFT JOIN market_category c ON c.id = p.primary_category_id
     LEFT JOIN seller s ON s.id = p.seller_id
     WHERE ${whereSql}
     ORDER BY p.updated_at DESC, p.name ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  return {
    items: rows.map((r) => {
      const sellerObj = r.seller_id
        ? {
            business_name: r.seller_business_name,
            full_address: r.seller_address,
            customer_care_phone: r.seller_phone,
            customer_care_email: r.seller_email,
            gstin: r.seller_gstin,
            msme_number: r.seller_msme,
          }
        : null;
      const missingChecklist = evaluatePublishChecklist(
        r,
        Array.from({ length: r.real_media_count || 0 }, () => ({ is_placeholder: false })),
        sellerObj,
      );
      return {
        ...r,
        cover_media: r.cover_media ? productMediaUrls(r.cover_media) : null,
        missing_checklist: missingChecklist,
      };
    }),
    total: countRes.rows[0].total,
    page,
    pageSize,
  };
}

export async function getAdminProductDetail(actor, productId) {
  const {
    rows: [p],
  } = await pool.query(
    `SELECT p.*, c.name AS category_name,
            vu.name AS verified_by_name, vu.email AS verified_by_email,
            s.name AS seller_name, s.business_name AS seller_business_name,
            s.full_address AS seller_full_address, s.customer_care_phone AS seller_phone,
            s.customer_care_email AS seller_email, s.gstin AS seller_gstin, s.msme_number AS seller_msme
     FROM product p
     LEFT JOIN market_category c ON c.id = p.primary_category_id
     LEFT JOIN user_account vu ON vu.id = p.verified_by
     LEFT JOIN seller s ON s.id = p.seller_id
     WHERE p.id = $1`,
    [productId],
  );
  if (!p) return null;

  const canAll =
    actor.has(PERMISSIONS.MANAGE_ALL_PRODUCTS) || actor.has(PERMISSIONS.APPROVE_PRODUCTS);
  if (!canAll && p.seller_id !== actor.account.seller_id && p.created_by !== actor.account.id) {
    return { forbidden: true };
  }

  const [addRes, mediaRes, offerRes, historyRes] = await Promise.all([
    pool.query("SELECT category_id FROM product_additional_category WHERE product_id = $1", [
      productId,
    ]),
    pool.query("SELECT * FROM product_media WHERE product_id = $1 ORDER BY sort_order ASC", [
      productId,
    ]),
    pool.query(
      `SELECT o.price_paise, o.merchant_sku, (SELECT COALESCE(sum(quantity),0)::int FROM stock WHERE offer_id = o.id) AS stock_qty
       FROM variant v JOIN offer o ON o.variant_id = v.id
       WHERE v.product_id = $1 ORDER BY o.id ASC LIMIT 1`,
      [productId],
    ),
    pool.query(
      "SELECT price_paise, mrp_paise, recorded_at FROM product_price_history WHERE product_id = $1 ORDER BY recorded_at DESC LIMIT 10",
      [productId],
    ),
  ]);

  const media = mediaRes.rows.map(productMediaUrls);
  const resolvedSeller = p.seller_id
    ? {
        business_name: p.seller_business_name,
        full_address: p.seller_full_address,
        customer_care_phone: p.seller_phone,
        customer_care_email: p.seller_email,
        gstin: p.seller_gstin,
        msme_number: p.seller_msme,
      }
    : null;

  return {
    ...p,
    price_paise: p.price_paise ?? offerRes.rows[0]?.price_paise ?? null,
    stock_qty: p.stock_qty ?? offerRes.rows[0]?.stock_qty ?? 0,
    sku: p.sku ?? offerRes.rows[0]?.merchant_sku ?? "",
    datasheet_url: p.datasheet_key ? mediaUrl(p.datasheet_key) : null,
    additional_category_ids: addRes.rows.map((r) => r.category_id),
    media,
    price_history: historyRes.rows,
    missing_checklist: evaluatePublishChecklist(p, media, resolvedSeller),
  };
}

function validateStatusPermission(actor, requestedStatus, rejectionReason) {
  const canAll = actor.has(PERMISSIONS.MANAGE_ALL_PRODUCTS);
  const canApprove = actor.has(PERMISSIONS.APPROVE_PRODUCTS);
  const canOwn = actor.has(PERMISSIONS.MANAGE_OWN_PRODUCTS);

  if (!canAll && !canApprove && !canOwn) {
    return { error: "You do not have permission to modify products.", status: 403 };
  }

  if (!canAll && !canApprove) {
    if (!["Draft", "Pending review"].includes(requestedStatus)) {
      return {
        error: "Sellers can only save products as Draft or Submit for review.",
        status: 403,
      };
    }
  }

  if (requestedStatus === "Live" && !canApprove) {
    return { error: "Only moderators with Approve products permission can publish Live.", status: 403 };
  }
  if (requestedStatus === "Rejected") {
    if (!canAll && !canApprove) {
      return { error: "Only moderators can reject products.", status: 403 };
    }
    if (!rejectionReason || !rejectionReason.trim()) {
      return { error: "Enter a rejection reason when rejecting a product.", status: 400 };
    }
  }
  return null;
}

async function resolveBrandReference(client, actor, data) {
  if (data.brand_id) {
    const {
      rows: [b],
    } = await client.query("SELECT id, name FROM brand WHERE id = $1", [data.brand_id]);
    if (!b) {
      throw Object.assign(new Error("Selected brand does not exist."), { status: 400 });
    }
    return { brandId: b.id, brandName: b.name };
  }
  if (data.brand?.trim()) {
    const rawName = data.brand.trim();
    const {
      rows: [found],
    } = await client.query("SELECT id, name FROM brand WHERE lower(trim(name)) = lower(trim($1))", [
      rawName,
    ]);
    if (found) return { brandId: found.id, brandName: found.name };

    // Auto-create brand as Approved if user can manage brands, otherwise Pending suggestion
    const bStatus = actor.has(PERMISSIONS.MANAGE_BRANDS) ? "Approved" : "Pending";
    let slug = slugifyCategoryName(rawName);
    const dupSlug = await client.query("SELECT 1 FROM brand WHERE slug = $1", [slug]);
    if (dupSlug.rowCount) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
    const {
      rows: [created],
    } = await client.query(
      `INSERT INTO brand (name, slug, status, created_by, approved_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, name`,
      [rawName, slug, bStatus, actor.account.id, bStatus === "Approved" ? actor.account.id : null],
    );
    return { brandId: created.id, brandName: created.name };
  }
  return { brandId: null, brandName: null };
}

async function syncProductCommerceRows(
  client,
  { productId, sellerId, pricePaise, stockQty, sku, specs, primaryCategoryId },
) {
  if (!pricePaise || Number(pricePaise) <= 0) {
    // Draft products without a price yet still sync market_definition specs safely
    const {
      rows: [rev],
    } = await client.query(
      "SELECT version FROM category_revision WHERE category_id = $1 ORDER BY version DESC LIMIT 1",
      [primaryCategoryId],
    );
    await client.query(
      `INSERT INTO market_definition (product_id, category_id, attrs, version)
       VALUES ($1, $2, $3::jsonb, $4)
       ON CONFLICT (product_id) DO UPDATE
       SET category_id = EXCLUDED.category_id, attrs = EXCLUDED.attrs, version = EXCLUDED.version`,
      [productId, primaryCategoryId, JSON.stringify(specs || {}), rev?.version || 1],
    );
    return;
  }

  const colour =
    typeof specs?.Colour === "string" && specs.Colour.trim()
      ? specs.Colour.trim()
      : typeof specs?.Color === "string" && specs.Color.trim()
        ? specs.Color.trim()
        : "Standard";
  const existingVar = await client.query(
    "SELECT id FROM variant WHERE product_id = $1 ORDER BY id ASC LIMIT 1",
    [productId],
  );
  let variantId = existingVar.rows[0]?.id;
  if (!variantId) {
    variantId = `${productId}-v1`;
    await client.query(
      "INSERT INTO variant (id, product_id, colour) VALUES ($1, $2, $3)",
      [variantId, productId, colour],
    );
  }

  const resolvedSeller = sellerId || "folio";
  const warehouseId = resolvedSeller === "folio" ? "f-blr" : `wh-${resolvedSeller}`;
  await client.query(
    "INSERT INTO warehouse (id, seller_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [warehouseId, resolvedSeller],
  );

  const existingOffer = await client.query(
    "SELECT id FROM offer WHERE variant_id = $1 AND seller_id = $2 ORDER BY id ASC LIMIT 1",
    [variantId, resolvedSeller],
  );
  const merchantSku = (sku && sku.trim()) || productId.toUpperCase();
  let offerId = existingOffer.rows[0]?.id;
  if (!offerId) {
    offerId = `off-${productId}`;
    await client.query(
      `INSERT INTO offer (id, variant_id, seller_id, merchant_sku, condition, price_paise, shipping_paise, eta_min, eta_max)
       VALUES ($1, $2, $3, $4, 'new', $5, 0, 2, 5)
       ON CONFLICT (id) DO UPDATE SET price_paise = EXCLUDED.price_paise, merchant_sku = EXCLUDED.merchant_sku`,
      [offerId, variantId, resolvedSeller, merchantSku, pricePaise],
    );
  } else {
    await client.query(
      "UPDATE offer SET price_paise = $2, merchant_sku = $3 WHERE id = $1",
      [offerId, pricePaise, merchantSku],
    );
  }

  await client.query(
    `INSERT INTO stock (offer_id, warehouse_id, seller_id, quantity)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (offer_id, warehouse_id) DO UPDATE SET quantity = EXCLUDED.quantity`,
    [offerId, warehouseId, resolvedSeller, stockQty],
  );

  const {
    rows: [rev],
  } = await client.query(
    "SELECT version FROM category_revision WHERE category_id = $1 ORDER BY version DESC LIMIT 1",
    [primaryCategoryId],
  );
  await client.query(
    `INSERT INTO market_definition (product_id, category_id, attrs, version)
     VALUES ($1, $2, $3::jsonb, $4)
     ON CONFLICT (product_id) DO UPDATE
     SET category_id = EXCLUDED.category_id, attrs = EXCLUDED.attrs, version = EXCLUDED.version`,
    [productId, primaryCategoryId, JSON.stringify(specs || {}), rev?.version || 1],
  );
}

export async function createAdminProduct(actor, input) {
  requireDemo();
  const parsed = ProductUpsertSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message || "Invalid product." };
  }
  const data = parsed.data;
  const permErr = validateStatusPermission(actor, data.status, data.rejection_reason);
  if (permErr) return { ok: false, status: permErr.status, error: permErr.error };

  const pricePaise = data.price_rupees ? Math.round(data.price_rupees * 100) : null;
  const mrpPaise = data.mrp_rupees ? Math.round(data.mrp_rupees * 100) : null;
  if (pricePaise && mrpPaise && mrpPaise < pricePaise) {
    return { ok: false, status: 400, error: "MRP cannot be lower than selling price." };
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (!(await isLeafCategory(client, data.primary_category_id))) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 400,
        error: "Products can only be assigned to leaf categories (categories with no subcategories).",
      };
    }

    const additionalIds = [...new Set(data.additional_category_ids)].filter(
      (id) => id !== data.primary_category_id,
    );
    for (const cid of additionalIds) {
      if (!(await isLeafCategory(client, cid))) {
        await client.query("ROLLBACK");
        return { ok: false, status: 400, error: "All additional categories must be leaf categories." };
      }
    }

    const inheritedFilters = await getInheritedFiltersForCategory(client, data.primary_category_id);
    const cleanSpecs = normalizeAndValidateSpecs(inheritedFilters, data.specs);
    const { brandId, brandName } = await resolveBrandReference(client, actor, data);

    let sellerId = "folio";
    if (actor.has(PERMISSIONS.MANAGE_ALL_PRODUCTS) && data.seller_id?.trim()) {
      const sCheck = await client.query("SELECT id FROM seller WHERE id = $1", [data.seller_id.trim()]);
      if (!sCheck.rowCount) {
        await client.query("ROLLBACK");
        return { ok: false, status: 400, error: "Selected seller does not exist." };
      }
      sellerId = data.seller_id.trim();
    } else if (!actor.has(PERMISSIONS.MANAGE_ALL_PRODUCTS) || actor.account.seller_id) {
      sellerId = await ensureSellerProfileForAccount(client, actor.account.id);
    }

    const {
      rows: [sellerRow],
    } = await client.query("SELECT * FROM seller WHERE id = $1", [sellerId]);

    const checklistInput = {
      name: data.name,
      brand_id: brandId,
      brand: brandName,
      price_paise: pricePaise,
      mrp_paise: mrpPaise,
      stock_qty: data.stock_qty,
      country_of_origin: data.country_of_origin,
      manufacturer_name: data.manufacturer_name,
      manufacturer_address: data.manufacturer_address,
      packer_importer_name: data.packer_importer_name,
      packer_importer_address: data.packer_importer_address,
      is_imported: data.is_imported,
      net_quantity: data.net_quantity,
      specs_verified: data.specs_verified,
    };
    if (data.status === "Live") {
      const missing = evaluatePublishChecklist(checklistInput, data.media, sellerRow);
      if (missing.length > 0) {
        await client.query("ROLLBACK");
        return {
          ok: false,
          status: 400,
          error: `Cannot publish Live. Missing required items: ${missing.join(", ")}`,
          missingFields: missing,
        };
      }
    }

    let code =
      data.reserved_code && isValidProductCode(data.reserved_code) ? data.reserved_code : generateProductCode();
    while ((await client.query("SELECT 1 FROM product WHERE code = $1", [code])).rowCount > 0) {
      code = generateProductCode();
    }
    const finalSlug = data.slug?.trim()
      ? buildProductSlug({ title: data.slug })
      : buildProductSlug({
          brand: brandName,
          title: data.name,
          spec: typeof cleanSpecs?.capacity === "number" ? `${cleanSpecs.capacity}mah` : undefined,
        });
    const productId = `p-${code}`;
    const descHtml = sanitizeRichHtml(data.description_html || "");
    const plainDesc = stripHtmlToText(descHtml) || data.name;
    const cleanKeyFeatures = (data.key_features || []).map((k) => k.trim()).filter(Boolean).slice(0, 10);
    const cleanSources = (data.source_links || []).map((s) => s.trim()).filter(Boolean);

    await client.query(
      `INSERT INTO product (
         id, name, description, code, slug, primary_category_id,
         seller_id, created_by, brand, brand_id, mpn, gtin,
         key_features, description_html, mrp_paise, price_paise, stock_qty, moq, sku, specs,
         in_the_box, warranty_period, warranty_terms, return_policy, delivery_info,
         generic_name, manufacturer_name, manufacturer_address,
         packer_importer_name, packer_importer_address, is_imported,
         country_of_origin, net_quantity, consumer_care, mfg_month_year,
         certifications, hsn_code, gst_rate, datasheet_key, datasheet_name,
         source_links, specs_verified, verified_by, verified_at,
         meta_title, meta_description, status, rejection_reason
       ) VALUES (
         $1,$2,$3,$4,$5,$6,
         $7,$8,$9,$10,$11,$12,
         $13,$14,$15,$16,$17,$18,$19,$20::jsonb,
         $21,$22,$23,$24,$25,
         $26,$27,$28,
         $29,$30,$31,
         $32,$33,$34,$35,
         $36,$37,$38,$39,$40,
         $41,$42,$43,$44,
         $45,$46,$47,$48
       )`,
      [
        productId,
        data.name,
        plainDesc,
        code,
        finalSlug,
        data.primary_category_id,
        sellerId,
        actor.account.id,
        brandName,
        brandId,
        data.mpn || null,
        data.gtin || null,
        cleanKeyFeatures,
        descHtml,
        mrpPaise,
        pricePaise,
        data.stock_qty,
        data.moq,
        data.sku || null,
        JSON.stringify(cleanSpecs),
        data.in_the_box || null,
        data.warranty_period || null,
        data.warranty_terms || null,
        data.return_policy || null,
        data.delivery_info || null,
        data.generic_name || null,
        data.manufacturer_name || null,
        data.manufacturer_address || null,
        data.packer_importer_name || null,
        data.packer_importer_address || null,
        data.is_imported,
        data.country_of_origin || null,
        data.net_quantity || null,
        data.consumer_care || null,
        data.mfg_month_year || null,
        data.certifications || null,
        data.hsn_code || null,
        data.gst_rate ?? null,
        data.datasheet_key || null,
        data.datasheet_name || null,
        cleanSources,
        data.specs_verified,
        data.specs_verified ? actor.account.id : null,
        data.specs_verified ? new Date() : null,
        data.meta_title || null,
        data.meta_description || null,
        data.status,
        data.status === "Rejected" ? data.rejection_reason : null,
      ],
    );

    if (pricePaise) {
      await client.query(
        "INSERT INTO product_price_history (product_id, price_paise, mrp_paise, changed_by) VALUES ($1, $2, $3, $4)",
        [productId, pricePaise, mrpPaise, actor.account.id],
      );
    }

    for (const cid of additionalIds) {
      await client.query(
        "INSERT INTO product_additional_category (product_id, category_id) VALUES ($1, $2)",
        [productId, cid],
      );
    }

    for (let i = 0; i < data.media.length; i++) {
      const m = data.media[i];
      await client.query(
        `INSERT INTO product_media (product_id, key_400, key_800, key_1600, alt_text, sort_order, width, height, is_placeholder)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          productId,
          m.key_400,
          m.key_800,
          m.key_1600,
          m.alt_text || `${data.name} – image ${i + 1}`,
          i,
          m.width || null,
          m.height || null,
          m.is_placeholder,
        ],
      );
    }

    await syncProductCommerceRows(client, {
      productId,
      sellerId,
      pricePaise,
      stockQty: data.stock_qty,
      sku: data.sku,
      specs: cleanSpecs,
      primaryCategoryId: data.primary_category_id,
    });

    await refreshProductSearchIndex(productId, client);

    await logAdminActivity(client, actor, {
      action:
        data.status === "Pending review"
          ? "Product submitted for review"
          : data.status === "Live"
            ? "Product created and published"
            : "Product created",
      entityType: "product",
      entityId: productId,
      oldValue: null,
      newValue: {
        name: data.name,
        code,
        slug: finalSlug,
        status: data.status,
        price_paise: pricePaise,
        stock_qty: data.stock_qty,
      },
    });

    await client.query("COMMIT");
    revalidateProductRoutes();
    return { ok: true, id: productId, code, slug: finalSlug };
  } catch (err) {
    await client.query("ROLLBACK");
    if (err?.status === 400) return { ok: false, status: 400, error: err.message };
    throw err;
  } finally {
    client.release();
  }
}

export async function updateAdminProduct(actor, productId, input) {
  requireDemo();
  const parsed = ProductUpsertSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message || "Invalid product." };
  }
  const data = parsed.data;

  const client = await pool.connect();
  let removedMediaKeys = [];
  try {
    await client.query("BEGIN");
    const {
      rows: [existing],
    } = await client.query("SELECT * FROM product WHERE id = $1 FOR UPDATE", [productId]);
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Product not found." };
    }

    const canAll = actor.has(PERMISSIONS.MANAGE_ALL_PRODUCTS);
    const canApprove = actor.has(PERMISSIONS.APPROVE_PRODUCTS);
    const isOwner =
      existing.seller_id === actor.account.seller_id ||
      existing.created_by === actor.account.id;

    if (!canAll && !canApprove && !isOwner) {
      await client.query("ROLLBACK");
      return { ok: false, status: 403, error: "You can only edit your own products." };
    }

    const permErr = validateStatusPermission(actor, data.status, data.rejection_reason);
    if (permErr) {
      await client.query("ROLLBACK");
      return { ok: false, status: permErr.status, error: permErr.error };
    }

    if (!(await isLeafCategory(client, data.primary_category_id))) {
      await client.query("ROLLBACK");
      return { ok: false, status: 400, error: "Products can only be assigned to leaf categories." };
    }

    const additionalIds = [...new Set(data.additional_category_ids)].filter(
      (id) => id !== data.primary_category_id,
    );
    for (const cid of additionalIds) {
      if (!(await isLeafCategory(client, cid))) {
        await client.query("ROLLBACK");
        return { ok: false, status: 400, error: "All additional categories must be leaf categories." };
      }
    }

    const pricePaise = data.price_rupees ? Math.round(data.price_rupees * 100) : null;
    const mrpPaise = data.mrp_rupees ? Math.round(data.mrp_rupees * 100) : null;
    if (pricePaise && mrpPaise && mrpPaise < pricePaise) {
      await client.query("ROLLBACK");
      return { ok: false, status: 400, error: "MRP cannot be lower than selling price." };
    }

    const inheritedFilters = await getInheritedFiltersForCategory(client, data.primary_category_id);
    const cleanSpecs = normalizeAndValidateSpecs(inheritedFilters, data.specs);
    const { brandId, brandName } = await resolveBrandReference(client, actor, data);

    let sellerId = existing.seller_id || actor.account.seller_id || "folio";
    if (canAll && data.seller_id?.trim()) {
      const sCheck = await client.query("SELECT id FROM seller WHERE id = $1", [data.seller_id.trim()]);
      if (!sCheck.rowCount) {
        await client.query("ROLLBACK");
        return { ok: false, status: 400, error: "Selected seller does not exist." };
      }
      sellerId = data.seller_id.trim();
    }
    const {
      rows: [sellerRow],
    } = await client.query("SELECT * FROM seller WHERE id = $1", [sellerId]);

    if (data.status === "Live" && !existing.is_legacy_live) {
      const missing = evaluatePublishChecklist(
        {
          name: data.name,
          brand_id: brandId,
          brand: brandName,
          price_paise: pricePaise,
          mrp_paise: mrpPaise,
          stock_qty: data.stock_qty,
          country_of_origin: data.country_of_origin,
          manufacturer_name: data.manufacturer_name,
          manufacturer_address: data.manufacturer_address,
          packer_importer_name: data.packer_importer_name,
          packer_importer_address: data.packer_importer_address,
          is_imported: data.is_imported,
          net_quantity: data.net_quantity,
          specs_verified: data.specs_verified,
        },
        data.media,
        sellerRow,
      );
      if (missing.length > 0) {
        await client.query("ROLLBACK");
        return {
          ok: false,
          status: 400,
          error: `Cannot publish Live. Missing required items: ${missing.join(", ")}`,
          missingFields: missing,
        };
      }
    }

    const nextSlug = data.slug?.trim()
      ? buildProductSlug({ title: data.slug })
      : existing.name !== data.name || (existing.brand || "") !== (brandName || "")
        ? buildProductSlug({
            brand: brandName,
            title: data.name,
          })
        : existing.slug;

    if (existing.slug && existing.slug !== nextSlug && existing.code) {
      await client.query(
        `INSERT INTO product_url_redirect (source_path, product_id)
         VALUES ($1, $2) ON CONFLICT (source_path) DO NOTHING`,
        [`/products/${existing.slug}/${existing.code}`, productId],
      );
    }

    const descHtml = sanitizeRichHtml(data.description_html || "");
    const plainDesc = stripHtmlToText(descHtml) || data.name;
    const nextRejection =
      data.status === "Rejected" ? data.rejection_reason?.trim() || existing.rejection_reason : null;
    const cleanKeyFeatures = (data.key_features || []).map((k) => k.trim()).filter(Boolean).slice(0, 10);
    const cleanSources = (data.source_links || []).map((s) => s.trim()).filter(Boolean);

    const verifiedChangedToTrue = Boolean(data.specs_verified && !existing.specs_verified);
    const nextVerifiedBy = data.specs_verified
      ? verifiedChangedToTrue
        ? actor.account.id
        : existing.verified_by || actor.account.id
      : null;
    const nextVerifiedAt = data.specs_verified
      ? verifiedChangedToTrue
        ? new Date()
        : existing.verified_at || new Date()
      : null;

    if (
      existing.datasheet_key &&
      existing.datasheet_key !== (data.datasheet_key || null)
    ) {
      removedMediaKeys.push(existing.datasheet_key);
    }

    await client.query(
      `UPDATE product
       SET name = $2, description = $3, slug = $4, primary_category_id = $5,
           seller_id = $6, brand = $7, brand_id = $8, mpn = $9, gtin = $10,
           key_features = $11, description_html = $12, mrp_paise = $13, price_paise = $14,
           stock_qty = $15, moq = $16, sku = $17, specs = $18::jsonb,
           in_the_box = $19, warranty_period = $20, warranty_terms = $21,
           return_policy = $22, delivery_info = $23,
           generic_name = $24, manufacturer_name = $25, manufacturer_address = $26,
           packer_importer_name = $27, packer_importer_address = $28, is_imported = $29,
           country_of_origin = $30, net_quantity = $31, consumer_care = $32,
           mfg_month_year = $33, certifications = $34, hsn_code = $35, gst_rate = $36,
           datasheet_key = $37, datasheet_name = $38, source_links = $39,
           specs_verified = $40, verified_by = $41, verified_at = $42,
           meta_title = $43, meta_description = $44,
           status = $45, rejection_reason = $46,
           is_legacy_live = CASE WHEN $45 = 'Live' AND is_legacy_live THEN true ELSE false END,
           updated_at = now()
       WHERE id = $1`,
      [
        productId,
        data.name,
        plainDesc,
        nextSlug,
        data.primary_category_id,
        sellerId,
        brandName,
        brandId,
        data.mpn || null,
        data.gtin || null,
        cleanKeyFeatures,
        descHtml,
        mrpPaise,
        pricePaise,
        data.stock_qty,
        data.moq,
        data.sku || null,
        JSON.stringify(cleanSpecs),
        data.in_the_box || null,
        data.warranty_period || null,
        data.warranty_terms || null,
        data.return_policy || null,
        data.delivery_info || null,
        data.generic_name || null,
        data.manufacturer_name || null,
        data.manufacturer_address || null,
        data.packer_importer_name || null,
        data.packer_importer_address || null,
        data.is_imported,
        data.country_of_origin || null,
        data.net_quantity || null,
        data.consumer_care || null,
        data.mfg_month_year || null,
        data.certifications || null,
        data.hsn_code || null,
        data.gst_rate ?? null,
        data.datasheet_key || null,
        data.datasheet_name || null,
        cleanSources,
        data.specs_verified,
        nextVerifiedBy,
        nextVerifiedAt,
        data.meta_title || null,
        data.meta_description || null,
        data.status,
        nextRejection,
      ],
    );

    if (
      pricePaise &&
      (pricePaise !== existing.price_paise || mrpPaise !== existing.mrp_paise)
    ) {
      await client.query(
        "INSERT INTO product_price_history (product_id, price_paise, mrp_paise, changed_by) VALUES ($1, $2, $3, $4)",
        [productId, pricePaise, mrpPaise, actor.account.id],
      );
    }

    await client.query("DELETE FROM product_additional_category WHERE product_id = $1", [
      productId,
    ]);
    for (const cid of additionalIds) {
      await client.query(
        "INSERT INTO product_additional_category (product_id, category_id) VALUES ($1, $2)",
        [productId, cid],
      );
    }

    const oldMediaRes = await client.query(
      "SELECT key_400, key_800, key_1600 FROM product_media WHERE product_id = $1",
      [productId],
    );
    const keepKeys = new Set(
      data.media.flatMap((m) => [m.key_400, m.key_800, m.key_1600]),
    );
    for (const m of oldMediaRes.rows) {
      for (const k of [m.key_400, m.key_800, m.key_1600]) {
        if (k && !keepKeys.has(k)) removedMediaKeys.push(k);
      }
    }

    await client.query("DELETE FROM product_media WHERE product_id = $1", [productId]);
    for (let i = 0; i < data.media.length; i++) {
      const m = data.media[i];
      await client.query(
        `INSERT INTO product_media (product_id, key_400, key_800, key_1600, alt_text, sort_order, width, height, is_placeholder)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          productId,
          m.key_400,
          m.key_800,
          m.key_1600,
          m.alt_text || `${data.name} – image ${i + 1}`,
          i,
          m.width || null,
          m.height || null,
          m.is_placeholder,
        ],
      );
    }

    await syncProductCommerceRows(client, {
      productId,
      sellerId,
      pricePaise,
      stockQty: data.stock_qty,
      sku: data.sku,
      specs: cleanSpecs,
      primaryCategoryId: data.primary_category_id,
    });

    await refreshProductSearchIndex(productId, client);

    const actionLabel =
      existing.status !== data.status
        ? data.status === "Live"
          ? "Product published live"
          : data.status === "Rejected"
            ? "Product rejected"
            : data.status === "Pending review"
              ? "Product submitted for review"
              : `Product status -> ${data.status}`
        : "Product updated";

    await logAdminActivity(client, actor, {
      action: actionLabel,
      entityType: "product",
      entityId: productId,
      oldValue: {
        name: existing.name,
        slug: existing.slug,
        status: existing.status,
        price_paise: existing.price_paise,
        stock_qty: existing.stock_qty,
      },
      newValue: {
        name: data.name,
        slug: nextSlug,
        status: data.status,
        price_paise: pricePaise,
        stock_qty: data.stock_qty,
        rejection_reason: nextRejection,
      },
    });

    await client.query("COMMIT");
    if (removedMediaKeys.length) {
      try {
        await deleteMediaKeys(removedMediaKeys);
      } catch (r2Err) {
        console.error("[media] R2 cleanup after update failed:", r2Err?.message || r2Err);
      }
    }
    revalidateProductRoutes();
    return { ok: true, id: productId, code: existing.code, slug: nextSlug };
  } catch (err) {
    await client.query("ROLLBACK");
    if (err?.status === 400) return { ok: false, status: 400, error: err.message };
    throw err;
  } finally {
    client.release();
  }
}

export async function moderateProductStatus(actor, productId, { status, rejection_reason }) {
  requireDemo();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const {
      rows: [existing],
    } = await client.query("SELECT * FROM product WHERE id = $1 FOR UPDATE", [productId]);
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Product not found." };
    }
    const permErr = validateStatusPermission(actor, status, rejection_reason);
    if (permErr) {
      await client.query("ROLLBACK");
      return { ok: false, status: permErr.status, error: permErr.error };
    }

    if (status === "Live") {
      const [mediaRes, sellerRes] = await Promise.all([
        client.query("SELECT * FROM product_media WHERE product_id = $1", [productId]),
        existing.seller_id
          ? client.query("SELECT * FROM seller WHERE id = $1", [existing.seller_id])
          : Promise.resolve({ rows: [] }),
      ]);
      const missing = evaluatePublishChecklist(existing, mediaRes.rows, sellerRes.rows[0]);
      if (missing.length > 0) {
        await client.query("ROLLBACK");
        return {
          ok: false,
          status: 400,
          error: `Cannot publish Live. Missing required items: ${missing.join(", ")}`,
          missingFields: missing,
        };
      }
    }

    const reason = status === "Rejected" ? rejection_reason.trim() : null;
    await client.query(
      "UPDATE product SET status = $2, rejection_reason = $3, updated_at = now() WHERE id = $1",
      [productId, status, reason],
    );
    await refreshProductSearchIndex(productId, client);
    await logAdminActivity(client, actor, {
      action: status === "Live" ? "Product published live" : status === "Rejected" ? "Product rejected" : `Product -> ${status}`,
      entityType: "product",
      entityId: productId,
      oldValue: { status: existing.status },
      newValue: { status, rejection_reason: reason },
    });
    await client.query("COMMIT");
    revalidateProductRoutes();
    return { ok: true };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function bulkPublishProducts(actor, productIds) {
  requireDemo();
  if (!actor.has(PERMISSIONS.APPROVE_PRODUCTS)) {
    return { ok: false, status: 403, error: "Only moderators with Approve products permission can bulk publish." };
  }
  const ids = [...new Set((productIds || []).map((x) => String(x).trim()).filter(Boolean))];
  if (!ids.length) {
    return { ok: false, status: 400, error: "Select at least one product to publish." };
  }

  const publishedIds = [];
  const skipped = [];

  for (const id of ids) {
    const res = await moderateProductStatus(actor, id, { status: "Live" });
    if (res.ok) {
      publishedIds.push(id);
    } else {
      const {
        rows: [p],
      } = await pool.query("SELECT name FROM product WHERE id = $1", [id]);
      skipped.push({
        id,
        name: p?.name || id,
        error: res.error,
        missingFields: res.missingFields || [],
      });
    }
  }

  return { ok: true, publishedIds, skipped };
}

export async function deleteAdminProduct(actor, productId) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_ALL_PRODUCTS)) {
    return { ok: false, status: 403, error: "Only administrators/catalog managers can delete products." };
  }

  const client = await pool.connect();
  let mediaKeys = [];
  try {
    await client.query("BEGIN");
    const {
      rows: [existing],
    } = await client.query("SELECT * FROM product WHERE id = $1 FOR UPDATE", [productId]);
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Product not found." };
    }

    const mediaRes = await client.query(
      "SELECT key_400, key_800, key_1600 FROM product_media WHERE product_id = $1",
      [productId],
    );
    mediaKeys = mediaRes.rows.flatMap((r) => [r.key_400, r.key_800, r.key_1600]);
    if (existing.datasheet_key) mediaKeys.push(existing.datasheet_key);

    const orderedRes = await client.query(
      `SELECT 1 FROM purchase_line pl
       JOIN offer o ON o.id = pl.offer_id
       JOIN variant v ON v.id = o.variant_id
       WHERE v.product_id = $1 LIMIT 1`,
      [productId],
    );
    if (orderedRes.rowCount > 0) {
      await client.query(
        "UPDATE product SET status = 'Archived', datasheet_key = NULL, datasheet_name = NULL, updated_at = now() WHERE id = $1",
        [productId],
      );
      await client.query("DELETE FROM product_media WHERE product_id = $1", [productId]);
      await logAdminActivity(client, actor, {
        action: "Product archived on delete (has order history)",
        entityType: "product",
        entityId: productId,
        oldValue: { name: existing.name, status: existing.status },
        newValue: { status: "Archived" },
      });
    } else {
      await client.query(
        `DELETE FROM stock WHERE offer_id IN (
           SELECT o.id FROM offer o JOIN variant v ON v.id = o.variant_id WHERE v.product_id = $1
         )`,
        [productId],
      );
      await client.query(
        `DELETE FROM basket_line WHERE offer_id IN (
           SELECT o.id FROM offer o JOIN variant v ON v.id = o.variant_id WHERE v.product_id = $1
         )`,
        [productId],
      );
      await client.query(
        "DELETE FROM offer WHERE variant_id IN (SELECT id FROM variant WHERE product_id = $1)",
        [productId],
      );
      await client.query("DELETE FROM variant WHERE product_id = $1", [productId]);
      await client.query("DELETE FROM market_definition WHERE product_id = $1", [productId]);
      await client.query("DELETE FROM product WHERE id = $1", [productId]);

      await logAdminActivity(client, actor, {
        action: "Product deleted",
        entityType: "product",
        entityId: productId,
        oldValue: { name: existing.name, code: existing.code },
        newValue: null,
      });
    }

    await client.query("COMMIT");
    if (mediaKeys.length) {
      try {
        await deleteMediaKeys(mediaKeys);
      } catch (r2Err) {
        console.error("[media] R2 cleanup after delete failed:", r2Err?.message || r2Err);
      }
    }
    revalidateProductRoutes();
    return { ok: true };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
