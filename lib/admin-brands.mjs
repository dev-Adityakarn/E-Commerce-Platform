import { revalidatePath } from "next/cache";
import { z } from "zod";
import { slugifyCategoryName } from "./category-slugs.mjs";
import { pool, requireDemo } from "./db.mjs";
import { deleteMediaKeys, mediaUrl } from "./media-storage.mjs";
import { logAdminActivity, PERMISSIONS } from "./rbac.mjs";
import { invalidateSearchCaches, refreshProductSearchIndex } from "./search-engine.mjs";

const BrandInputSchema = z.object({
  name: z.string().trim().min(1, "Brand name is required").max(120),
  slug: z.string().trim().max(120).optional().nullable(),
  logo_key: z.string().trim().max(300).optional().nullable(),
  country: z.string().trim().max(80).optional().nullable(),
  website: z
    .string()
    .trim()
    .max(300)
    .optional()
    .nullable()
    .refine((v) => !v || /^https?:\/\//i.test(v), "Website must start with http:// or https://"),
  status: z.enum(["Approved", "Pending"]).optional(),
});

function revalidateBrandRoutes() {
  invalidateSearchCaches();
  try {
    revalidatePath("/", "layout");
    revalidatePath("/search");
    revalidatePath("/admin/brands");
    revalidatePath("/admin/products");
  } catch {
    // Safe outside request context.
  }
}

export async function listBrands({ search = "", status = "", approvedOnly = false } = {}) {
  const params = [];
  const where = ["1=1"];
  if (approvedOnly) {
    where.push("b.status = 'Approved'");
  } else if (status === "Approved" || status === "Pending") {
    params.push(status);
    where.push(`b.status = $${params.length}`);
  }
  if (search && search.trim()) {
    params.push(`%${search.trim().toLowerCase()}%`);
    where.push(`(lower(b.name) LIKE $${params.length} OR lower(b.slug) LIKE $${params.length})`);
  }

  const { rows } = await pool.query(
    `SELECT b.*,
            u.name AS created_by_name, u.email AS created_by_email,
            (SELECT COUNT(*)::int FROM product p WHERE p.brand_id = b.id) AS product_count
     FROM brand b
     LEFT JOIN user_account u ON u.id = b.created_by
     WHERE ${where.join(" AND ")}
     ORDER BY (CASE WHEN b.status = 'Pending' THEN 0 ELSE 1 END), b.name ASC`,
    params,
  );
  return rows.map((r) => ({
    ...r,
    logo_url: r.logo_key ? mediaUrl(r.logo_key) : null,
  }));
}

export async function createBrand(actor, input) {
  requireDemo();
  const canManage = actor.has(PERMISSIONS.MANAGE_BRANDS);
  const canSuggest =
    canManage ||
    actor.has(PERMISSIONS.MANAGE_ALL_PRODUCTS) ||
    actor.has(PERMISSIONS.MANAGE_OWN_PRODUCTS);

  if (!canSuggest) {
    return { ok: false, status: 403, error: "Forbidden." };
  }

  const parsed = BrandInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message || "Invalid brand." };
  }
  const data = parsed.data;
  const slug = slugifyCategoryName(data.slug?.trim() || data.name);
  const status = canManage ? data.status || "Approved" : "Pending";

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const dup = await client.query(
      "SELECT id FROM brand WHERE lower(trim(name)) = lower(trim($1)) OR slug = $2",
      [data.name, slug],
    );
    if (dup.rowCount > 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 409, error: "A brand with that name or slug already exists." };
    }

    const {
      rows: [created],
    } = await client.query(
      `INSERT INTO brand (name, slug, logo_key, country, website, status, created_by, approved_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        data.name.trim(),
        slug,
        data.logo_key || null,
        data.country?.trim() || null,
        data.website?.trim() || null,
        status,
        actor.account.id,
        status === "Approved" ? actor.account.id : null,
      ],
    );

    await logAdminActivity(client, actor, {
      action: status === "Pending" ? "Brand suggested" : "Brand created",
      entityType: "brand",
      entityId: created.id,
      oldValue: null,
      newValue: { name: created.name, slug: created.slug, status },
    });

    await client.query("COMMIT");
    revalidateBrandRoutes();
    return {
      ok: true,
      brand: {
        ...created,
        logo_url: created.logo_key ? mediaUrl(created.logo_key) : null,
      },
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function updateBrand(actor, brandId, input) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_BRANDS)) {
    return { ok: false, status: 403, error: "Only admins with Manage brands permission can edit brands." };
  }

  const parsed = BrandInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message || "Invalid brand." };
  }
  const data = parsed.data;
  const slug = slugifyCategoryName(data.slug?.trim() || data.name);

  const client = await pool.connect();
  let removedLogoKey = null;
  try {
    await client.query("BEGIN");
    const {
      rows: [existing],
    } = await client.query("SELECT * FROM brand WHERE id = $1 FOR UPDATE", [brandId]);
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Brand not found." };
    }

    const dup = await client.query(
      "SELECT id FROM brand WHERE id <> $1 AND (lower(trim(name)) = lower(trim($2)) OR slug = $3)",
      [brandId, data.name, slug],
    );
    if (dup.rowCount > 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 409, error: "Another brand already uses that name or slug." };
    }

    const nextLogo = data.logo_key === undefined ? existing.logo_key : data.logo_key || null;
    if (existing.logo_key && existing.logo_key !== nextLogo) {
      removedLogoKey = existing.logo_key;
    }

    const nextStatus = data.status || existing.status;
    const {
      rows: [updated],
    } = await client.query(
      `UPDATE brand
       SET name = $2,
           slug = $3,
           logo_key = $4,
           country = $5,
           website = $6,
           status = $7,
           approved_by = CASE WHEN $7 = 'Approved' AND approved_by IS NULL THEN $8 ELSE approved_by END,
           updated_at = now()
       WHERE id = $1
       RETURNING *`,
      [
        brandId,
        data.name.trim(),
        slug,
        nextLogo,
        data.country?.trim() || null,
        data.website?.trim() || null,
        nextStatus,
        actor.account.id,
      ],
    );

    const affected = await client.query(
      "UPDATE product SET brand = $2, updated_at = now() WHERE brand_id = $1 RETURNING id",
      [brandId, updated.name],
    );
    for (const p of affected.rows) {
      await refreshProductSearchIndex(p.id, client);
    }

    await logAdminActivity(client, actor, {
      action:
        existing.status === "Pending" && nextStatus === "Approved"
          ? "Brand approved"
          : "Brand updated",
      entityType: "brand",
      entityId: brandId,
      oldValue: { name: existing.name, slug: existing.slug, status: existing.status },
      newValue: { name: updated.name, slug: updated.slug, status: updated.status },
    });

    await client.query("COMMIT");
    if (removedLogoKey) {
      try {
        await deleteMediaKeys([removedLogoKey]);
      } catch (err) {
        console.error("[brand] logo cleanup error:", err?.message || err);
      }
    }
    revalidateBrandRoutes();
    return {
      ok: true,
      brand: {
        ...updated,
        logo_url: updated.logo_key ? mediaUrl(updated.logo_key) : null,
      },
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function mergeBrands(actor, sourceBrandId, targetBrandId) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_BRANDS)) {
    return { ok: false, status: 403, error: "Forbidden." };
  }
  if (!sourceBrandId || !targetBrandId || sourceBrandId === targetBrandId) {
    return { ok: false, status: 400, error: "Choose two different brands to merge." };
  }

  const client = await pool.connect();
  let removedLogo = null;
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      "SELECT * FROM brand WHERE id IN ($1, $2) FOR UPDATE",
      [sourceBrandId, targetBrandId],
    );
    const source = rows.find((r) => r.id === sourceBrandId);
    const target = rows.find((r) => r.id === targetBrandId);
    if (!source || !target) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Source or target brand not found." };
    }

    const moved = await client.query(
      "UPDATE product SET brand_id = $2, brand = $3, updated_at = now() WHERE brand_id = $1 RETURNING id",
      [source.id, target.id, target.name],
    );
    for (const p of moved.rows) {
      await refreshProductSearchIndex(p.id, client);
    }

    removedLogo = source.logo_key || null;
    await client.query("DELETE FROM brand WHERE id = $1", [source.id]);

    await logAdminActivity(client, actor, {
      action: "Brand merged",
      entityType: "brand",
      entityId: target.id,
      oldValue: { merged_from: source.name, products_moved: moved.rowCount },
      newValue: { merged_into: target.name },
    });

    await client.query("COMMIT");
    if (removedLogo) {
      try {
        await deleteMediaKeys([removedLogo]);
      } catch (err) {
        console.error("[brand merge] logo cleanup error:", err?.message || err);
      }
    }
    revalidateBrandRoutes();
    return { ok: true, movedCount: moved.rowCount };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteBrand(actor, brandId) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_BRANDS)) {
    return { ok: false, status: 403, error: "Forbidden." };
  }

  const client = await pool.connect();
  let removedLogo = null;
  try {
    await client.query("BEGIN");
    const {
      rows: [existing],
    } = await client.query("SELECT * FROM brand WHERE id = $1 FOR UPDATE", [brandId]);
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Brand not found." };
    }

    const used = await client.query(
      "SELECT COUNT(*)::int AS cnt FROM product WHERE brand_id = $1",
      [brandId],
    );
    if (used.rows[0].cnt > 0) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        error: `Cannot delete "${existing.name}" while ${used.rows[0].cnt} product(s) use it. Merge it into another brand first.`,
      };
    }

    removedLogo = existing.logo_key || null;
    await client.query("DELETE FROM brand WHERE id = $1", [brandId]);
    await logAdminActivity(client, actor, {
      action: "Brand deleted",
      entityType: "brand",
      entityId: brandId,
      oldValue: { name: existing.name, slug: existing.slug },
      newValue: null,
    });
    await client.query("COMMIT");

    if (removedLogo) {
      try {
        await deleteMediaKeys([removedLogo]);
      } catch (err) {
        console.error("[brand delete] logo cleanup error:", err?.message || err);
      }
    }
    revalidateBrandRoutes();
    return { ok: true };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
