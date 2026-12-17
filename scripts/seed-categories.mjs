import { pool, requireDemo } from "../lib/db.mjs";
import { loadEnvLocal } from "../lib/site-config.mjs";
import {
  DEFAULT_ROLES,
  SEED_CATEGORIES,
  SEED_GROUPS,
} from "../lib/category-seed-data.mjs";
import {
  buildProductSlug,
  generateProductCode,
  parseCategoryLabel,
  slugifyCategoryName,
} from "../lib/category-slugs.mjs";

loadEnvLocal();
requireDemo();

const LEGACY_PRODUCT_ASSIGNMENTS = [
  {
    id: "tara-flask",
    slug: "tara-steel-bottle",
    code: "k4t7r2f8x9",
    categorySlug: "drinkware",
    parentSlug: "kitchen-dining",
  },
  {
    id: "aangan-light",
    slug: "aangan-desk-lamp",
    code: "m8n3a5g9p2",
    categorySlug: "table-lamps",
    parentSlug: "home-decor",
  },
  {
    id: "safar-pack",
    slug: "safar-daypack",
    code: "s6f4r8p3k7",
    categorySlug: "travel-bags",
    parentSlug: "bags-luggage",
  },
  {
    id: "field-notes",
    slug: "fieldwork-notebook",
    code: "w9n2d6b4c5",
    categorySlug: "notebooks-diaries",
    parentSlug: "stationery-office-supplies",
  },
];

function filtersToRequiredKeys(filters) {
  return (filters || []).map((f) => f.name);
}

function filtersToSchema(filters) {
  const schema = {};
  for (const f of filters || []) {
    if (f.type === "dropdown" || f.type === "multi_select") {
      schema[f.name] = { type: "choice", choices: f.options || [] };
    } else if (f.type === "number") {
      schema[f.name] = { type: "integer" };
    } else {
      schema[f.name] = { type: "text" };
    }
  }
  return schema;
}

export async function runSeed(client) {
  await client.query("SELECT pg_advisory_xact_lock(940321)");

  // 1. Seed default RBAC roles (6b)
  for (const role of DEFAULT_ROLES) {
    await client.query(
      `INSERT INTO rbac_role (name, slug, permissions, is_system)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (slug) DO UPDATE
       SET name = EXCLUDED.name, permissions = EXCLUDED.permissions, is_system = EXCLUDED.is_system`,
      [role.name, role.slug, role.permissions, role.isSystem],
    );
  }

  // 2. Seed Home Page Groups (idempotent by name)
  const groupIds = new Map();
  for (const g of SEED_GROUPS) {
    const existing = await client.query(
      "SELECT id FROM home_page_group WHERE name = $1",
      [g.name],
    );
    if (existing.rowCount) {
      groupIds.set(g.name, existing.rows[0].id);
    } else {
      const inserted = await client.query(
        "INSERT INTO home_page_group (name, sort_order) VALUES ($1, $2) RETURNING id",
        [g.name, g.sortOrder],
      );
      groupIds.set(g.name, inserted.rows[0].id);
    }
  }

  // 3. Seed 359 categories in exact tree order (reusing 3 legacy DB rows)
  // If pre-seed DB only contains the 3 legacy categories (no tree seeded yet),
  // clear their numbers so the tree assigns sequential numbers cleanly from 1001.
  const preSeedCheck = await client.query(
    `SELECT count(*)::int AS other_count
     FROM market_category
     WHERE id NOT IN (
       '14141414-0000-4000-8000-000000000001',
       '14141414-0000-4000-8000-000000000002',
       '14141414-0000-4000-8000-000000000003'
     )`,
  );
  if (preSeedCheck.rows[0].other_count === 0) {
    await client.query("ALTER TABLE market_category ALTER COLUMN category_number DROP NOT NULL");
    await client.query("UPDATE market_category SET category_number = NULL");
  }

  let treeCounter = 1000;
  const lookup = new Map(); // `${level}:${parentSlug||''}:${slug}` -> row id

  async function upsertCategory({
    name,
    slug,
    parentId,
    level,
    groupId,
    showOnHome,
    sortOrder,
    icon,
    shortDescription,
    pageTitleOverride,
    titleTemplate,
    filters,
    legacyId,
    legacySlug,
  }) {
    treeCounter += 1;
    const assignedNumber = treeCounter;
    const reqKeys = filtersToRequiredKeys(filters);

    let existingRow = null;
    if (legacyId) {
      existingRow = (
        await client.query("SELECT * FROM market_category WHERE id = $1", [
          legacyId,
        ])
      ).rows[0];
    }
    if (!existingRow) {
      existingRow = (
        await client.query(
          `SELECT * FROM market_category
           WHERE parent IS NOT DISTINCT FROM $1 AND slug = $2 AND deleted_at IS NULL`,
          [parentId, slug],
        )
      ).rows[0];
    }
    if (!existingRow && legacySlug) {
      existingRow = (
        await client.query(
          `SELECT * FROM market_category
           WHERE parent IS NOT DISTINCT FROM $1 AND slug = $2 AND deleted_at IS NULL`,
          [parentId, legacySlug],
        )
      ).rows[0];
    }

    let id;
    let finalNumber;
    if (existingRow) {
      id = existingRow.id;
      finalNumber = existingRow.category_number || assignedNumber;
      const oldSlug = existingRow.slug;

      await client.query(
        `UPDATE market_category
         SET name = $2,
             slug = $3,
             parent = $4,
             level = $5,
             group_id = COALESCE(group_id, $6),
             show_on_home = COALESCE($7, show_on_home),
             sort_order = CASE WHEN category_number IS NULL THEN $8 ELSE sort_order END,
             category_number = COALESCE(category_number, $9),
             icon = COALESCE(icon, $10),
             short_description = COALESCE(short_description, $11),
             page_title_override = COALESCE(page_title_override, $12),
             title_template = CASE WHEN COALESCE(title_template, '') = '' THEN COALESCE($15, '') ELSE title_template END,
             filters = CASE WHEN jsonb_array_length(filters) = 0 THEN $13::jsonb ELSE filters END,
             required_keys = CASE WHEN array_length(required_keys, 1) IS NULL THEN $14 ELSE required_keys END,
             updated_at = now()
         WHERE id = $1`,
        [
          id,
          name,
          slug,
          parentId,
          level,
          groupId,
          showOnHome,
          sortOrder,
          finalNumber,
          icon,
          shortDescription,
          pageTitleOverride,
          JSON.stringify(filters || []),
          reqKeys,
          titleTemplate || "",
        ],
      );

      // Record redirect for legacy UUID URLs and renamed slugs (e.g., table-lighting -> table-lamps)
      if (legacyId) {
        const hasLegacyRedirect = await client.query(
          "SELECT 1 FROM category_redirect WHERE source_legacy_id = $1",
          [legacyId],
        );
        if (!hasLegacyRedirect.rowCount) {
          await client.query(
            `INSERT INTO category_redirect (category_id, source_legacy_id, source_slug, target_category_id)
             VALUES ($1, $2, $3, $1)`,
            [id, legacyId, oldSlug !== slug ? oldSlug : legacySlug || null],
          );
        }
      } else if (oldSlug && oldSlug !== slug) {
        const hasSlugRedirect = await client.query(
          "SELECT 1 FROM category_redirect WHERE category_id = $1 AND source_slug = $2",
          [id, oldSlug],
        );
        if (!hasSlugRedirect.rowCount) {
          await client.query(
            `INSERT INTO category_redirect (category_id, source_number, source_slug, target_category_id)
             VALUES ($1, $2, $3, $1)`,
            [id, finalNumber, oldSlug],
          );
        }
      }
    } else {
      let candidateNumber = assignedNumber;
      const numCheck = await client.query(
        "SELECT 1 FROM market_category WHERE category_number = $1",
        [candidateNumber],
      );
      if (numCheck.rowCount > 0) {
        const nextRow = await client.query(
          "SELECT (COALESCE(MAX(category_number), 1000) + 1)::int AS next_num FROM market_category",
        );
        candidateNumber = nextRow.rows[0].next_num;
      }
      finalNumber = candidateNumber;
      const inserted = await client.query(
        `INSERT INTO market_category (
           name, parent, required_keys, category_number, slug, level,
           group_id, show_on_home, sort_order, visible, icon,
           short_description, page_title_override, title_template, filters
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true,$10,$11,$12,$13,$14::jsonb)
         RETURNING id`,
        [
          name,
          parentId,
          reqKeys,
          finalNumber,
          slug,
          level,
          groupId,
          showOnHome,
          sortOrder,
          icon,
          shortDescription,
          pageTitleOverride,
          titleTemplate || "",
          JSON.stringify(filters || []),
        ],
      );
      id = inserted.rows[0].id;
      if (filters && filters.length > 0) {
        await client.query(
          `INSERT INTO category_revision (category_id, version, schema)
           SELECT $1, COALESCE(MAX(version), 0) + 1, $2::jsonb
           FROM category_revision WHERE category_id = $1`,
          [id, JSON.stringify(filtersToSchema(filters))],
        );
      }
    }
    return { id, number: finalNumber };
  }

  for (let topIdx = 0; topIdx < SEED_CATEGORIES.length; topIdx++) {
    const top = SEED_CATEGORIES[topIdx];
    const parsedTop = parseCategoryLabel(top.name);
    const topSlug = top.slug || slugifyCategoryName(parsedTop.name);
    const topRes = await upsertCategory({
      name: parsedTop.name,
      slug: topSlug,
      parentId: null,
      level: 1,
      groupId: groupIds.get(top.group),
      showOnHome: true,
      sortOrder: topIdx + 1,
      icon: top.icon || null,
      shortDescription: parsedTop.shortDescription,
      pageTitleOverride: top.pageTitleOverride || null,
      titleTemplate: top.titleTemplate || "",
      filters: top.filters || [],
      legacyId: null,
      legacySlug: null,
    });
    lookup.set(`1::${topSlug}`, topRes.id);

    for (let subIdx = 0; subIdx < top.children.length; subIdx++) {
      const sub = top.children[subIdx];
      const parsedSub = parseCategoryLabel(sub.name);
      const subSlug = sub.slug || slugifyCategoryName(parsedSub.name);
      const subRes = await upsertCategory({
        name: parsedSub.name,
        slug: subSlug,
        parentId: topRes.id,
        level: 2,
        groupId: null,
        showOnHome: false,
        sortOrder: subIdx + 1,
        icon: null,
        shortDescription: parsedSub.shortDescription,
        pageTitleOverride: null,
        titleTemplate: sub.titleTemplate || "",
        filters: sub.filters || [],
        legacyId: sub.legacyId || null,
        legacySlug: sub.legacySlug || null,
      });
      lookup.set(`2:${topSlug}:${subSlug}`, subRes.id);

      for (let leafIdx = 0; leafIdx < (sub.children || []).length; leafIdx++) {
        const leafRaw = sub.children[leafIdx];
        const leafObj = typeof leafRaw === "string" ? { name: leafRaw } : leafRaw;
        const parsedLeaf = parseCategoryLabel(leafObj.name);
        const leafSlug = slugifyCategoryName(parsedLeaf.name);
        const leafRes = await upsertCategory({
          name: parsedLeaf.name,
          slug: leafSlug,
          parentId: subRes.id,
          level: 3,
          groupId: null,
          showOnHome: false,
          sortOrder: leafIdx + 1,
          icon: null,
          shortDescription: parsedLeaf.shortDescription,
          pageTitleOverride: null,
          titleTemplate: leafObj.titleTemplate || "",
          filters: leafObj.filters || [],
          legacyId: null,
          legacySlug: null,
        });
        lookup.set(`3:${subSlug}:${leafSlug}`, leafRes.id);
      }
    }
  }

  // 4. Populate related categories (only when currently empty to preserve admin edits)
  for (const top of SEED_CATEGORIES) {
    if (!top.relatedRefs?.length) continue;
    const topId = lookup.get(`1::${top.slug}`);
    if (!topId) continue;
    const relatedIds = top.relatedRefs
      .map((r) => lookup.get(`${r.level}:${r.parentSlug || ""}:${r.slug}`))
      .filter(Boolean);
    if (relatedIds.length) {
      await client.query(
        `UPDATE market_category
         SET related_category_ids = CASE WHEN cardinality(related_category_ids) = 0 THEN $2::uuid[] ELSE related_category_ids END
         WHERE id = $1`,
        [topId, relatedIds],
      );
    }
  }

  // 5. Ensure any unnumbered categories get unique numbers and advance sequence cleanly
  const maxBefore = (
    await client.query(
      "SELECT COALESCE(MAX(category_number), 1000)::int AS max_num FROM market_category",
    )
  ).rows[0].max_num;
  await client.query("SELECT setval('category_number_seq', $1, true)", [
    Math.max(maxBefore, treeCounter),
  ]);
  await client.query(
    `UPDATE market_category
     SET category_number = nextval('category_number_seq')
     WHERE category_number IS NULL`,
  );
  await client.query(
    "ALTER TABLE market_category ALTER COLUMN category_number SET NOT NULL",
  );

  // 6. Map the 4 existing products cleanly without deleting or renaming them
  for (const prod of LEGACY_PRODUCT_ASSIGNMENTS) {
    const existing = (
      await client.query("SELECT id, name, slug, code, primary_category_id FROM product WHERE id = $1", [
        prod.id,
      ])
    ).rows[0];
    if (!existing) continue;

    const catId = lookup.get(`2:${prod.parentSlug}:${prod.categorySlug}`) || null;
    const targetCode = existing.code && /^[23456789abcdefghjkmnpqrstuvwxyz]{10}$/.test(existing.code)
      ? existing.code
      : prod.code;
    const targetSlug = existing.slug || prod.slug || buildProductSlug({ title: existing.name });

    await client.query(
      `UPDATE product
       SET code = $2,
           slug = $3,
           primary_category_id = COALESCE(primary_category_id, $4),
           seller_id = COALESCE(seller_id, (
             SELECT o.seller_id FROM variant v JOIN offer o ON o.variant_id = v.id
             WHERE v.product_id = $1 ORDER BY o.id LIMIT 1
           )),
           price_paise = COALESCE(price_paise, (
             SELECT MIN(o.price_paise + o.shipping_paise) FROM variant v JOIN offer o ON o.variant_id = v.id
             WHERE v.product_id = $1
           )),
           stock_qty = COALESCE(NULLIF(stock_qty, 0), (
             SELECT COALESCE(SUM(st.quantity), 0)::int FROM variant v JOIN offer o ON o.variant_id = v.id JOIN stock st ON st.offer_id = o.id
             WHERE v.product_id = $1
           )),
           status = COALESCE(status, 'Live')
       WHERE id = $1`,
      [prod.id, targetCode, targetSlug, catId],
    );

    if (catId) {
      await client.query(
        `INSERT INTO market_definition (product_id, category_id, attrs, version)
         VALUES ($1, $2, '{}'::jsonb, 1)
         ON CONFLICT (product_id) DO UPDATE SET category_id = EXCLUDED.category_id`,
        [prod.id, catId],
      );
    }

    await client.query(
      `INSERT INTO product_url_redirect (source_path, product_id)
       VALUES ($1, $2)
       ON CONFLICT (source_path) DO NOTHING`,
      [`/products/${prod.id}`, prod.id],
    );
  }

  // Ensure any remaining products in DB also have 10-char unambiguous codes & slugs
  const uncoded = (
    await client.query("SELECT id, name, code, slug FROM product")
  ).rows;
  for (const row of uncoded) {
    if (!row.code || !/^[23456789abcdefghjkmnpqrstuvwxyz]{10}$/.test(row.code)) {
      let code = generateProductCode();
      while (
        (await client.query("SELECT 1 FROM product WHERE code = $1", [code]))
          .rowCount > 0
      ) {
        code = generateProductCode();
      }
      const slug = row.slug || buildProductSlug({ title: row.name });
      await client.query("UPDATE product SET code = $2, slug = $3 WHERE id = $1", [
        row.id,
        code,
        slug,
      ]);
      await client.query(
        `INSERT INTO product_url_redirect (source_path, product_id)
         VALUES ($1, $2) ON CONFLICT (source_path) DO NOTHING`,
        [`/products/${row.id}`, row.id],
      );
    }
  }

  return {
    groups: SEED_GROUPS.length,
    categoriesSeeded: treeCounter - 1000,
  };
}

if (import.meta.url === new URL(process.argv[1], "file://").href) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const summary = await runSeed(client);
    await client.query("COMMIT");
    console.log("Seed completed:", summary);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}
