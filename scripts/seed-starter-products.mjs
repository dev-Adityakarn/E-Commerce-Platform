#!/usr/bin/env node
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildProductSlug,
  generateProductCode,
  slugifyCategoryName,
} from "../lib/category-slugs.mjs";
import { pool, requireDemo } from "../lib/db.mjs";
import { sanitizeRichHtml, stripHtmlToText } from "../lib/sanitize.mjs";
import { refreshProductSearchIndex } from "../lib/search-engine.mjs";

const LITHIUM_SAFETY_HTML =
  '<p><strong>Safety Notice:</strong> Stay within the manufacturer&apos;s maximum continuous discharge current and charge limits, always integrate a properly rated Battery Management System (BMS) with cell-level voltage and temperature protection, and source cells strictly from authorized distributors.</p>';

function buildDescriptionHtml(item, isLithiumCell) {
  const parts = [];
  if (item.shortDescription) {
    parts.push(`<p>${String(item.shortDescription).trim()}</p>`);
  }
  if (Array.isArray(item.descriptionParagraphs)) {
    for (const p of item.descriptionParagraphs) {
      if (String(p || "").trim()) parts.push(`<p>${String(p).trim()}</p>`);
    }
  }
  if (Array.isArray(item.keyFeatures) && item.keyFeatures.length > 0) {
    parts.push(
      `<h3>Key Specifications &amp; Highlights</h3><ul>${item.keyFeatures
        .map((f) => `<li>${String(f).trim()}</li>`)
        .join("")}</ul>`,
    );
  }
  if (isLithiumCell) {
    parts.push(LITHIUM_SAFETY_HTML);
  }
  return item.descriptionHtml ? sanitizeRichHtml(item.descriptionHtml) : sanitizeRichHtml(parts.join("\n"));
}

function stableStarterId(categorySlug, brand, mpn, fallbackTitle) {
  const slugPart = slugifyCategoryName(`${brand}-${mpn || fallbackTitle}`)
    .slice(0, 56)
    .replace(/-+$/g, "");
  const catPart = slugifyCategoryName(categorySlug).slice(0, 24);
  return `st-${catPart}-${slugPart}`.slice(0, 88);
}

async function upsertBrand(client, name, country = null, website = null) {
  const cleanName = String(name || "").trim();
  const slug = slugifyCategoryName(cleanName);
  const existing = await client.query(
    `SELECT id, name FROM brand WHERE lower(slug) = lower($1) OR lower(name) = lower($2) LIMIT 1`,
    [slug, cleanName],
  );
  if (existing.rowCount > 0) {
    if (country || website) {
      await client.query(
        `UPDATE brand SET
           country = COALESCE(NULLIF($2, ''), country),
           website = COALESCE(NULLIF($3, ''), website),
           status = 'Approved',
           updated_at = NOW()
         WHERE id = $1`,
        [existing.rows[0].id, country || "", website || ""],
      );
    }
    return existing.rows[0];
  }
  const { rows } = await client.query(
    `INSERT INTO brand (name, slug, country, website, status)
     VALUES ($1, $2, $3, $4, 'Approved')
     RETURNING id, name`,
    [cleanName, slug, country || null, website || null],
  );
  return rows[0];
}

async function seedBatch(batchPath) {
  requireDemo();
  const raw = JSON.parse(readFileSync(path.resolve(batchPath), "utf8"));
  const items = Array.isArray(raw) ? raw : raw.products || [];
  if (items.length === 0) {
    console.log("No products in batch:", batchPath);
    return;
  }

  const client = await pool.connect();
  const summary = { inserted: 0, updated: 0, perCategory: {} };
  try {
    await client.query("BEGIN");

    // Ensure Folio Supply seller exists for starter drafts
    await client.query(
      `INSERT INTO seller (id, name, kind, trading_paused, business_name)
       VALUES ('folio', 'Folio Supply', 'first_party', false, 'Folio Supply')
       ON CONFLICT (id) DO NOTHING`,
    );

    const { rows: catRows } = await client.query(
      `SELECT id, slug, name FROM market_category WHERE deleted_at IS NULL`,
    );
    const catBySlug = new Map(catRows.map((c) => [c.slug, c]));

    const brandCache = new Map();
    const touchedIds = [];

    for (const item of items) {
      const cat = catBySlug.get(item.categorySlug);
      if (!cat) {
        throw new Error(`Unknown categorySlug: ${item.categorySlug}`);
      }
      if (!Array.isArray(item.sourceLinks) || item.sourceLinks.length === 0) {
        throw new Error(`Product "${item.title}" missing official sourceLinks`);
      }
      for (const link of item.sourceLinks) {
        if (String(link).includes("vertexaisearch.cloud.google.com")) {
          throw new Error(`Refusing redirect proxy URL in sourceLinks for "${item.title}": ${link}`);
        }
      }

      const brandKey = String(item.brand).trim().toLowerCase();
      let brandRow = brandCache.get(brandKey);
      if (!brandRow) {
        brandRow = await upsertBrand(client, item.brand, item.brandCountry, item.brandWebsite);
        brandCache.set(brandKey, brandRow);
      }

      const id = stableStarterId(item.categorySlug, item.brand, item.mpn, item.title);
      const isLiCell =
        Boolean(item.isLithiumCell) ||
        [
          "18650-cells",
          "21700-cells",
          "26650-cells",
          "32650-32700-cells",
          "32140-cells",
          "prismatic-cells",
          "pouch-cells",
          "sodium-ion-cells",
          "lto-cells",
        ].includes(item.categorySlug);

      const descHtml = buildDescriptionHtml(item, isLiCell);
      const descText = stripHtmlToText(descHtml).slice(0, 600);
      const slug = buildProductSlug(item.title, id);

      // Clean empty/nullish spec keys so nothing appears as fake strings
      const cleanSpecs = {};
      if (item.specs && typeof item.specs === "object") {
        for (const [k, v] of Object.entries(item.specs)) {
          if (v !== undefined && v !== null && String(v).trim() !== "") {
            cleanSpecs[k] = v;
          }
        }
      }

      const existing = await client.query(`SELECT id, code FROM product WHERE id = $1`, [id]);
      if (existing.rowCount > 0) {
        await client.query(
          `UPDATE product SET
             name = $2,
             description = $3,
             description_html = $4,
             slug = $5,
             primary_category_id = $6,
             seller_id = 'folio',
             brand = $7,
             brand_id = $8,
             mpn = $9,
             gtin = $10,
             moq = $11,
             key_features = $12,
             in_the_box = $13,
             warranty_period = $14,
             generic_name = $15,
             hsn_code = $16,
             certifications = $17,
             specs = $18,
             source_links = $19,
             specs_verified = false,
             price_paise = NULL,
             mrp_paise = NULL,
             stock_qty = 0,
             status = 'Draft',
             is_legacy_live = false,
             updated_at = NOW()
           WHERE id = $1`,
          [
            id,
            item.title,
            descText,
            descHtml,
            slug,
            cat.id,
            brandRow.name,
            brandRow.id,
            item.mpn || null,
            item.gtin || null,
            item.moq || 1,
            item.keyFeatures || [],
            item.inTheBox || null,
            item.warrantyPeriod || null,
            item.genericName || null,
            item.hsnCode || null,
            item.certifications || null,
            JSON.stringify(cleanSpecs),
            item.sourceLinks,
          ],
        );
        summary.updated += 1;
      } else {
        // Generate unique 10-char code
        let code = generateProductCode();
        for (let attempt = 0; attempt < 8; attempt++) {
          const dup = await client.query(`SELECT 1 FROM product WHERE code = $1`, [code]);
          if (dup.rowCount === 0) break;
          code = generateProductCode();
        }
        await client.query(
          `INSERT INTO product (
             id, name, description, description_html, code, slug, primary_category_id,
             seller_id, brand, brand_id, mpn, gtin, moq, key_features,
             in_the_box, warranty_period, generic_name, hsn_code, certifications,
             specs, source_links, specs_verified, price_paise, mrp_paise, stock_qty,
             status, is_legacy_live
           ) VALUES (
             $1, $2, $3, $4, $5, $6, $7,
             'folio', $8, $9, $10, $11, $12, $13,
             $14, $15, $16, $17, $18,
             $19, $20, false, NULL, NULL, 0,
             'Draft', false
           )`,
          [
            id,
            item.title,
            descText,
            descHtml,
            code,
            slug,
            cat.id,
            brandRow.name,
            brandRow.id,
            item.mpn || null,
            item.gtin || null,
            item.moq || 1,
            item.keyFeatures || [],
            item.inTheBox || null,
            item.warrantyPeriod || null,
            item.genericName || null,
            item.hsnCode || null,
            item.certifications || null,
            JSON.stringify(cleanSpecs),
            item.sourceLinks,
          ],
        );
        summary.inserted += 1;
      }

      // Ensure neutral placeholder media
      await client.query(`DELETE FROM product_media WHERE product_id = $1`, [id]);
      await client.query(
        `INSERT INTO product_media (
           product_id, key_400, key_800, key_1600, alt_text, sort_order, width, height, is_placeholder
         ) VALUES ($1, '/placeholder-product.svg', '/placeholder-product.svg', '/placeholder-product.svg', $2, 0, 1000, 1000, true)`,
        [id, `${item.title} image coming soon`],
      );

      touchedIds.push(id);
      summary.perCategory[item.categorySlug] = (summary.perCategory[item.categorySlug] || 0) + 1;
    }

    for (const id of touchedIds) {
      await refreshProductSearchIndex(id, client);
    }

    await client.query("COMMIT");
    console.log(
      `Batch "${path.basename(batchPath)}" complete: inserted=${summary.inserted}, updated=${summary.updated}`,
    );
    console.log("Per-category counts:", JSON.stringify(summary.perCategory));
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Failed seeding batch:", err);
    process.exitCode = 1;
  } finally {
    client.release();
  }
}

const batchFiles = process.argv.slice(2);
if (batchFiles.length === 0) {
  console.error("Usage: node scripts/seed-starter-products.mjs <batch1.json> [batch2.json ...]");
  process.exit(1);
}
for (const file of batchFiles) {
  await seedBatch(file);
}
await pool.end();
