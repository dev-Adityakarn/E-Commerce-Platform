import { revalidatePath } from "next/cache";
import { z } from "zod";
import { slugifyCategoryName } from "./category-slugs.mjs";
import { pool, requireDemo } from "./db.mjs";
import { deleteMediaKeys } from "./media-storage.mjs";
import { logAdminActivity } from "./rbac.mjs";
import { sanitizeRichHtml } from "./sanitize.mjs";
import { invalidateSearchCaches, refreshProductSearchIndex } from "./search-engine.mjs";

export const CategoryFilterDefSchema = z.object({
  name: z.string().trim().min(1, "Filter name is required").max(60),
  type: z.enum(["text", "number", "dropdown", "multi_select", "boolean"]),
  options: z.array(z.string().trim().min(1).max(80)).default([]),
  unit: z.string().trim().max(24).optional().nullable(),
  filterable: z.boolean().default(true),
  key_spec: z.boolean().default(false),
  spec_group: z.enum(["General", "Electrical", "Physical", "Certifications"]).default("General"),
});

export const CategoryUpsertSchema = z.object({
  name: z.string().trim().min(2, "Category name must be at least 2 characters").max(120),
  slug: z.string().trim().max(120).optional().nullable(),
  parent: z.string().uuid().optional().nullable(),
  group_id: z.string().uuid().optional().nullable(),
  show_on_home: z.boolean().optional(),
  sort_order: z.coerce.number().int().min(0).max(100000).optional(),
  visible: z.boolean().optional(),
  icon: z.string().trim().max(300).optional().nullable(),
  short_description: z.string().trim().max(300).optional().nullable(),
  page_title_override: z.string().trim().max(160).optional().nullable(),
  title_template: z.string().trim().max(240).optional().nullable(),
  meta_title: z.string().trim().max(160).optional().nullable(),
  meta_description: z.string().trim().max(320).optional().nullable(),
  intro_text: z.string().max(50000).optional().nullable(),
  filters: z.array(CategoryFilterDefSchema).optional(),
  related_category_ids: z.array(z.string().uuid()).optional(),
});

function revalidateCatalogRoutes() {
  invalidateSearchCaches();
  try {
    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/categories");
    revalidatePath("/sitemap.xml");
    revalidatePath("/admin/categories");
  } catch {
    // Ignored outside Next server context.
  }
}

export async function getCategoryTreeWithCounts() {
  const { rows } = await pool.query(`
    SELECT
      c.id,
      c.name,
      c.slug,
      c.category_number,
      c.parent,
      c.level,
      c.group_id,
      g.name AS group_name,
      c.show_on_home,
      c.sort_order,
      c.visible,
      c.icon,
      c.short_description,
      c.page_title_override,
      c.title_template,
      c.meta_title,
      c.meta_description,
      c.intro_text,
      c.filters,
      c.related_category_ids,
      c.required_keys,
      (
        SELECT COUNT(DISTINCT p.id)::int
        FROM product p
        LEFT JOIN product_additional_category pac ON pac.product_id = p.id
        WHERE p.primary_category_id = c.id OR pac.category_id = c.id
      ) AS direct_product_count,
      (
        SELECT COUNT(*)::int
        FROM market_category ch
        WHERE ch.parent = c.id AND ch.deleted_at IS NULL
      ) AS child_count
    FROM market_category c
    LEFT JOIN home_page_group g ON g.id = c.group_id
    WHERE c.deleted_at IS NULL
    ORDER BY c.level ASC, c.sort_order ASC, c.name ASC
  `);

  const byId = new Map();
  for (const r of rows) {
    byId.set(r.id, {
      ...r,
      filters: Array.isArray(r.filters) ? r.filters : [],
      inherited_filters: [],
      total_product_count: r.direct_product_count || 0,
      children: [],
    });
  }

  const roots = [];
  for (const node of byId.values()) {
    if (node.parent && byId.has(node.parent)) {
      byId.get(node.parent).children.push(node);
    } else {
      roots.push(node);
    }
  }

  function propagate(node, parentInherited) {
    const merged = new Map();
    for (const f of parentInherited) merged.set(f.name, f);
    for (const f of node.filters || []) merged.set(f.name, f);
    node.inherited_filters = Array.from(merged.values());

    let totalProducts = node.direct_product_count || 0;
    for (const child of node.children) {
      totalProducts += propagate(child, node.inherited_filters);
    }
    node.total_product_count = totalProducts;
    return totalProducts;
  }

  for (const root of roots) {
    propagate(root, []);
  }

  return { flat: Array.from(byId.values()), roots };
}

export async function getInheritedFiltersForCategory(client, categoryId) {
  const { rows } = await client.query(
    `WITH RECURSIVE anc AS (
       SELECT id, parent, level, filters FROM market_category WHERE id = $1 AND deleted_at IS NULL
       UNION ALL
       SELECT c.id, c.parent, c.level, c.filters
       FROM market_category c
       JOIN anc a ON c.id = a.parent
       WHERE c.deleted_at IS NULL
     )
     SELECT filters FROM anc ORDER BY level ASC`,
    [categoryId],
  );
  const merged = new Map();
  for (const r of rows) {
    for (const f of Array.isArray(r.filters) ? r.filters : []) {
      merged.set(f.name, f);
    }
  }
  return Array.from(merged.values());
}

function filtersToSchemaObj(filters) {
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

async function appendCategoryRevisionIfChanged(client, categoryId, inheritedFilters) {
  const targetSchema = filtersToSchemaObj(inheritedFilters);
  const {
    rows: [latest],
  } = await client.query(
    "SELECT version, schema FROM category_revision WHERE category_id = $1 ORDER BY version DESC LIMIT 1",
    [categoryId],
  );
  const nextVersion = (latest?.version || 0) + 1;
  if (!latest || JSON.stringify(latest.schema) !== JSON.stringify(targetSchema)) {
    await client.query(
      "INSERT INTO category_revision (category_id, version, schema) VALUES ($1, $2, $3::jsonb)",
      [categoryId, nextVersion, JSON.stringify(targetSchema)],
    );
  }
}

export async function createCategory(actor, input) {
  requireDemo();
  const parsed = CategoryUpsertSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || "Invalid category payload.",
    };
  }
  const data = parsed.data;
  const cleanSlug = slugifyCategoryName(data.slug || data.name);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let level = 1;
    let groupId = data.group_id || null;
    if (data.parent) {
      const {
        rows: [parentRow],
      } = await client.query(
        "SELECT id, level FROM market_category WHERE id = $1 AND deleted_at IS NULL FOR SHARE",
        [data.parent],
      );
      if (!parentRow) {
        await client.query("ROLLBACK");
        return { ok: false, status: 404, error: "Parent category does not exist." };
      }
      if (parentRow.level >= 3) {
        await client.query("ROLLBACK");
        return { ok: false, status: 400, error: "Categories cannot go deeper than 3 levels." };
      }
      level = parentRow.level + 1;
      groupId = null;
    }

    const dup = await client.query(
      `SELECT 1 FROM market_category
       WHERE parent IS NOT DISTINCT FROM $1 AND slug = $2 AND deleted_at IS NULL`,
      [data.parent || null, cleanSlug],
    );
    if (dup.rowCount) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        error: `A sibling category with slug "${cleanSlug}" already exists.`,
      };
    }

    const maxOrderRes = await client.query(
      "SELECT COALESCE(MAX(sort_order), 0)::int AS m FROM market_category WHERE parent IS NOT DISTINCT FROM $1 AND deleted_at IS NULL",
      [data.parent || null],
    );
    const sortOrder = data.sort_order ?? maxOrderRes.rows[0].m + 1;
    const filters = data.filters || [];
    const reqKeys = filters.map((f) => f.name);
    const sanitizedIntro = sanitizeRichHtml(data.intro_text || "");

    const {
      rows: [created],
    } = await client.query(
      `INSERT INTO market_category (
         name, parent, required_keys, slug, level, group_id,
         show_on_home, sort_order, visible, icon, short_description,
         page_title_override, title_template, meta_title, meta_description, intro_text,
         filters, related_category_ids
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         $7, $8, $9, $10, $11,
         $12, $13, $14, $15, $16,
         $17::jsonb, $18::uuid[]
       )
       RETURNING *`,
      [
        data.name,
        data.parent || null,
        reqKeys,
        cleanSlug,
        level,
        groupId,
        level === 1 ? Boolean(data.show_on_home) : false,
        sortOrder,
        data.visible ?? true,
        data.icon || null,
        data.short_description || null,
        data.page_title_override || null,
        data.title_template || "",
        data.meta_title || null,
        data.meta_description || null,
        sanitizedIntro,
        JSON.stringify(filters),
        data.related_category_ids || [],
      ],
    );

    const inherited = await getInheritedFiltersForCategory(client, created.id);
    await appendCategoryRevisionIfChanged(client, created.id, inherited);

    await logAdminActivity(client, actor, {
      action: "Category created",
      entityType: "category",
      entityId: created.id,
      oldValue: null,
      newValue: {
        name: created.name,
        slug: created.slug,
        category_number: created.category_number,
        parent: created.parent,
        level: created.level,
      },
    });

    await client.query("COMMIT");
    revalidateCatalogRoutes();
    return { ok: true, category: created };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function updateCategory(actor, categoryId, input) {
  requireDemo();
  const parsed = CategoryUpsertSchema.partial().safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || "Invalid category update.",
    };
  }
  const data = parsed.data;

  const client = await pool.connect();
  let removedR2Key = null;
  try {
    await client.query("BEGIN");
    const {
      rows: [existing],
    } = await client.query(
      "SELECT * FROM market_category WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
      [categoryId],
    );
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Category not found." };
    }

    const nextName = data.name ?? existing.name;
    const nextSlug =
      data.slug !== undefined && data.slug !== null && data.slug.trim() !== ""
        ? slugifyCategoryName(data.slug)
        : data.name !== undefined && data.name !== existing.name && data.slug === undefined
          ? slugifyCategoryName(data.name)
          : existing.slug;

    // Handle parent / level move safely
    let nextParent = existing.parent;
    let nextLevel = existing.level;
    if (data.parent !== undefined && data.parent !== existing.parent) {
      if (data.parent === categoryId) {
        await client.query("ROLLBACK");
        return { ok: false, status: 400, error: "A category cannot be its own parent." };
      }

      const subtreeRes = await client.query(
        `WITH RECURSIVE sub AS (
           SELECT id, level, 1 AS rel_depth FROM market_category WHERE id = $1 AND deleted_at IS NULL
           UNION ALL
           SELECT c.id, c.level, s.rel_depth + 1
           FROM market_category c
           JOIN sub s ON c.parent = s.id
           WHERE c.deleted_at IS NULL
         )
         SELECT id, rel_depth FROM sub`,
        [categoryId],
      );
      const subtreeHeight = Math.max(...subtreeRes.rows.map((r) => r.rel_depth));
      const descendantIds = new Set(subtreeRes.rows.map((r) => r.id));

      if (data.parent) {
        if (descendantIds.has(data.parent)) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            status: 400,
            error: "Cannot move a category underneath one of its own subcategories.",
          };
        }
        const {
          rows: [targetParent],
        } = await client.query(
          "SELECT id, level FROM market_category WHERE id = $1 AND deleted_at IS NULL FOR SHARE",
          [data.parent],
        );
        if (!targetParent) {
          await client.query("ROLLBACK");
          return { ok: false, status: 404, error: "Target parent category not found." };
        }
        if (targetParent.level + subtreeHeight > 3) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            status: 400,
            error: "Moving this category here would exceed the maximum 3 category levels.",
          };
        }
        nextParent = targetParent.id;
        nextLevel = targetParent.level + 1;
      } else {
        nextParent = null;
        nextLevel = 1;
      }
    }

    const dup = await client.query(
      `SELECT 1 FROM market_category
       WHERE parent IS NOT DISTINCT FROM $1 AND slug = $2 AND deleted_at IS NULL AND id <> $3`,
      [nextParent, nextSlug, categoryId],
    );
    if (dup.rowCount) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        error: `A sibling category with slug "${nextSlug}" already exists.`,
      };
    }

    const nextGroupId =
      nextLevel === 1
        ? data.group_id !== undefined
          ? data.group_id
          : existing.group_id
        : null;
    const nextShowOnHome =
      nextLevel === 1
        ? data.show_on_home !== undefined
          ? data.show_on_home
          : existing.show_on_home
        : false;
    const nextFilters = data.filters !== undefined ? data.filters : existing.filters;
    const nextReqKeys = (Array.isArray(nextFilters) ? nextFilters : []).map((f) => f.name);
    const nextIntro =
      data.intro_text !== undefined
        ? sanitizeRichHtml(data.intro_text || "")
        : existing.intro_text;
    const nextIcon = data.icon !== undefined ? data.icon || null : existing.icon;
    if (
      existing.icon &&
      existing.icon.startsWith("categories/") &&
      existing.icon !== nextIcon
    ) {
      removedR2Key = existing.icon;
    }

    const {
      rows: [updated],
    } = await client.query(
      `UPDATE market_category
       SET name = $2,
           slug = $3,
           parent = $4,
           level = $5,
           group_id = $6,
           show_on_home = $7,
           sort_order = $8,
           visible = $9,
           icon = $10,
           short_description = $11,
           page_title_override = $12,
           title_template = $13,
           meta_title = $14,
           meta_description = $15,
           intro_text = $16,
           filters = $17::jsonb,
           required_keys = $18,
           related_category_ids = $19::uuid[],
           updated_at = now()
       WHERE id = $1
       RETURNING *`,
      [
        categoryId,
        nextName,
        nextSlug,
        nextParent,
        nextLevel,
        nextGroupId,
        nextShowOnHome,
        data.sort_order ?? existing.sort_order,
        data.visible ?? existing.visible,
        nextIcon,
        data.short_description !== undefined
          ? data.short_description || null
          : existing.short_description,
        data.page_title_override !== undefined
          ? data.page_title_override || null
          : existing.page_title_override,
        data.title_template !== undefined
          ? data.title_template || ""
          : existing.title_template || "",
        data.meta_title !== undefined ? data.meta_title || null : existing.meta_title,
        data.meta_description !== undefined
          ? data.meta_description || null
          : existing.meta_description,
        nextIntro,
        JSON.stringify(nextFilters || []),
        nextReqKeys,
        data.related_category_ids ?? existing.related_category_ids,
      ],
    );

    // Update descendant levels if moved
    if (nextLevel !== existing.level) {
      const levelDelta = nextLevel - existing.level;
      await client.query(
        `WITH RECURSIVE sub AS (
           SELECT id FROM market_category WHERE parent = $1 AND deleted_at IS NULL
           UNION ALL
           SELECT c.id FROM market_category c JOIN sub s ON c.parent = s.id WHERE c.deleted_at IS NULL
         )
         UPDATE market_category SET level = level + $2, group_id = NULL, show_on_home = false
         WHERE id IN (SELECT id FROM sub)`,
        [categoryId, levelDelta],
      );
    }

    // Record 301 redirect if slug changed (direct to target_category_id so never chained)
    if (existing.slug !== nextSlug) {
      await client.query(
        `INSERT INTO category_redirect (category_id, source_number, source_slug, target_category_id)
         VALUES ($1, $2, $3, $1)`,
        [categoryId, existing.category_number, existing.slug],
      );
    }

    // Refresh category revision on self & descendants when filters or parent changed
    const descRows = await client.query(
      `WITH RECURSIVE sub AS (
         SELECT id FROM market_category WHERE id = $1 AND deleted_at IS NULL
         UNION ALL
         SELECT c.id FROM market_category c JOIN sub s ON c.parent = s.id WHERE c.deleted_at IS NULL
       )
       SELECT id FROM sub`,
      [categoryId],
    );
    for (const d of descRows.rows) {
      const inherited = await getInheritedFiltersForCategory(client, d.id);
      await appendCategoryRevisionIfChanged(client, d.id, inherited);
    }

    // Refresh search index on products in this subtree when category name or hierarchy changes
    const affectedProdRows = await client.query(
      `SELECT DISTINCT p.id FROM product p
       LEFT JOIN product_additional_category pac ON pac.product_id = p.id
       WHERE p.primary_category_id = ANY($1::uuid[]) OR pac.category_id = ANY($1::uuid[])`,
      [descRows.rows.map((r) => r.id)],
    );
    for (const pr of affectedProdRows.rows) {
      await refreshProductSearchIndex(pr.id, client);
    }

    await logAdminActivity(client, actor, {
      action:
        existing.visible !== updated.visible
          ? updated.visible
            ? "Category shown"
            : "Category hidden"
          : existing.parent !== updated.parent
            ? "Category moved"
            : "Category updated",
      entityType: "category",
      entityId: categoryId,
      oldValue: {
        name: existing.name,
        slug: existing.slug,
        parent: existing.parent,
        visible: existing.visible,
        show_on_home: existing.show_on_home,
      },
      newValue: {
        name: updated.name,
        slug: updated.slug,
        parent: updated.parent,
        visible: updated.visible,
        show_on_home: updated.show_on_home,
      },
    });

    await client.query("COMMIT");
    if (removedR2Key) {
      try {
        await deleteMediaKeys([removedR2Key]);
      } catch (r2Err) {
        console.error("[media] R2 icon cleanup failed:", r2Err?.message || r2Err);
      }
    }
    revalidateCatalogRoutes();
    return { ok: true, category: updated };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function reorderCategories(actor, parentId, orderedIds) {
  requireDemo();
  const parsed = z.array(z.string().uuid()).min(1).safeParse(orderedIds);
  if (!parsed.success) {
    return { ok: false, status: 400, error: "Invalid category reorder payload." };
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (let i = 0; i < parsed.data.length; i++) {
      await client.query(
        `UPDATE market_category
         SET sort_order = $2, updated_at = now()
         WHERE id = $1 AND parent IS NOT DISTINCT FROM $3 AND deleted_at IS NULL`,
        [parsed.data[i], i + 1, parentId || null],
      );
    }
    await logAdminActivity(client, actor, {
      action: "Categories reordered",
      entityType: "category",
      entityId: parentId || "root",
      oldValue: null,
      newValue: { parent: parentId || null, orderedIds: parsed.data },
    });
    await client.query("COMMIT");
    revalidateCatalogRoutes();
    return { ok: true };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteCategory(actor, categoryId) {
  requireDemo();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const {
      rows: [existing],
    } = await client.query(
      "SELECT * FROM market_category WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
      [categoryId],
    );
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Category not found." };
    }

    const childRes = await client.query(
      "SELECT count(*)::int AS cnt FROM market_category WHERE parent = $1 AND deleted_at IS NULL",
      [categoryId],
    );
    if (childRes.rows[0].cnt > 0) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        error: `Cannot delete "${existing.name}" because it has ${childRes.rows[0].cnt} subcategories. Delete or move them first.`,
      };
    }

    const prodRes = await client.query(
      `SELECT (
         (SELECT COUNT(*) FROM product WHERE primary_category_id = $1) +
         (SELECT COUNT(*) FROM product_additional_category WHERE category_id = $1) +
         (SELECT COUNT(*) FROM market_definition WHERE category_id = $1)
       )::int AS cnt`,
      [categoryId],
    );
    if (prodRes.rows[0].cnt > 0) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        error: `Cannot delete "${existing.name}" because products are still assigned to it.`,
      };
    }

    // Find nearest visible ancestor for single-hop 301 redirect
    let redirectTargetId = null;
    if (existing.parent) {
      const ancRes = await client.query(
        `WITH RECURSIVE anc AS (
           SELECT id, parent, level, visible, deleted_at FROM market_category WHERE id = $1
           UNION ALL
           SELECT c.id, c.parent, c.level, c.visible, c.deleted_at
           FROM market_category c JOIN anc a ON c.id = a.parent
         )
         SELECT id FROM anc WHERE visible = true AND deleted_at IS NULL ORDER BY level DESC LIMIT 1`,
        [existing.parent],
      );
      redirectTargetId = ancRes.rows[0]?.id || null;
    }

    await client.query(
      `UPDATE market_category
       SET deleted_at = now(), visible = false, show_on_home = false, updated_at = now()
       WHERE id = $1`,
      [categoryId],
    );

    await client.query(
      `UPDATE category_redirect
       SET target_category_id = $2
       WHERE target_category_id = $1`,
      [categoryId, redirectTargetId],
    );
    await client.query(
      `INSERT INTO category_redirect (category_id, source_number, source_slug, target_category_id)
       VALUES ($1, $2, $3, $4)`,
      [categoryId, existing.category_number, existing.slug, redirectTargetId],
    );

    await logAdminActivity(client, actor, {
      action: "Category deleted",
      entityType: "category",
      entityId: categoryId,
      oldValue: {
        name: existing.name,
        slug: existing.slug,
        category_number: existing.category_number,
      },
      newValue: { deleted: true, redirect_target_id: redirectTargetId },
    });

    await client.query("COMMIT");
    if (existing.icon && existing.icon.startsWith("categories/")) {
      try {
        await deleteMediaKeys([existing.icon]);
      } catch (r2Err) {
        console.error("[media] R2 icon cleanup failed:", r2Err?.message || r2Err);
      }
    }
    revalidateCatalogRoutes();
    return { ok: true };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
