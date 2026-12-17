import { z } from "zod";
import { slugifyCategoryName } from "./category-slugs.mjs";
import { pool, requireDemo } from "./db.mjs";
import {
  ALL_PERMISSION_CODES,
  ensureSellerProfileForAccount,
  logAdminActivity,
  PERMISSIONS,
} from "./rbac.mjs";

const RolePayloadSchema = z.object({
  name: z.string().trim().min(2, "Role name must be at least 2 characters").max(80),
  permissions: z
    .array(z.string())
    .min(1, "Select at least one permission")
    .refine(
      (arr) => arr.every((p) => ALL_PERMISSION_CODES.includes(p)),
      "Invalid permission code",
    ),
});

export async function listRoles() {
  const { rows } = await pool.query(`
    SELECT r.*, COUNT(ur.account_id)::int AS user_count
    FROM rbac_role r
    LEFT JOIN rbac_user_role ur ON ur.role_id = r.id
    GROUP BY r.id
    ORDER BY r.is_system DESC, r.name ASC
  `);
  return rows;
}

export async function createCustomRole(actor, input) {
  requireDemo();
  const parsed = RolePayloadSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message || "Invalid role." };
  }
  const slug = slugifyCategoryName(parsed.data.name);
  const perms = [...new Set(parsed.data.permissions)];

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const dup = await client.query(
      "SELECT 1 FROM rbac_role WHERE lower(name) = lower($1) OR slug = $2",
      [parsed.data.name, slug],
    );
    if (dup.rowCount) {
      await client.query("ROLLBACK");
      return { ok: false, status: 409, error: "A role with that name already exists." };
    }
    const {
      rows: [created],
    } = await client.query(
      `INSERT INTO rbac_role (name, slug, permissions, is_system)
       VALUES ($1, $2, $3, false) RETURNING *`,
      [parsed.data.name, slug, perms],
    );
    await logAdminActivity(client, actor, {
      action: "Custom role created",
      entityType: "rbac_role",
      entityId: created.id,
      oldValue: null,
      newValue: { name: created.name, permissions: created.permissions },
    });
    await client.query("COMMIT");
    return { ok: true, role: created };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function updateCustomRole(actor, roleId, input) {
  requireDemo();
  const parsed = RolePayloadSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message || "Invalid role." };
  }
  const perms = [...new Set(parsed.data.permissions)];

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const {
      rows: [existing],
    } = await client.query("SELECT * FROM rbac_role WHERE id = $1 FOR UPDATE", [roleId]);
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Role not found." };
    }
    if (existing.is_system || existing.slug === "super-admin") {
      await client.query("ROLLBACK");
      return { ok: false, status: 403, error: "Built-in system roles cannot be modified." };
    }

    const dup = await client.query(
      "SELECT 1 FROM rbac_role WHERE lower(name) = lower($1) AND id <> $2",
      [parsed.data.name, roleId],
    );
    if (dup.rowCount) {
      await client.query("ROLLBACK");
      return { ok: false, status: 409, error: "Another role already uses that name." };
    }

    const {
      rows: [updated],
    } = await client.query(
      "UPDATE rbac_role SET name = $2, permissions = $3 WHERE id = $1 RETURNING *",
      [roleId, parsed.data.name, perms],
    );
    await logAdminActivity(client, actor, {
      action: "Custom role updated",
      entityType: "rbac_role",
      entityId: roleId,
      oldValue: { name: existing.name, permissions: existing.permissions },
      newValue: { name: updated.name, permissions: updated.permissions },
    });
    await client.query("COMMIT");
    return { ok: true, role: updated };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteCustomRole(actor, roleId) {
  requireDemo();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const {
      rows: [existing],
    } = await client.query("SELECT * FROM rbac_role WHERE id = $1 FOR UPDATE", [roleId]);
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Role not found." };
    }
    if (existing.is_system || existing.slug === "super-admin") {
      await client.query("ROLLBACK");
      return { ok: false, status: 403, error: "Built-in system roles cannot be deleted." };
    }
    await client.query("DELETE FROM rbac_role WHERE id = $1", [roleId]);
    await logAdminActivity(client, actor, {
      action: "Custom role deleted",
      entityType: "rbac_role",
      entityId: roleId,
      oldValue: { name: existing.name, permissions: existing.permissions },
      newValue: null,
    });
    await client.query("COMMIT");
    return { ok: true };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function listUsersWithRoles({ search = "", page = 1, pageSize = 25 } = {}) {
  const offset = (Math.max(1, page) - 1) * pageSize;
  const params = [];
  let where = "1=1";
  if (search.trim()) {
    params.push(`%${search.trim().toLowerCase()}%`);
    where = `(lower(u.email) LIKE $1 OR lower(u.name) LIKE $1 OR lower(u.mobile) LIKE $1)`;
  }

  const countRes = await pool.query(
    `SELECT COUNT(*)::int AS total FROM user_account u WHERE ${where}`,
    params,
  );

  params.push(pageSize, offset);
  const { rows } = await pool.query(
    `SELECT
       u.id, u.name, u.email, u.mobile, u.seller_id, u.created_at,
       COALESCE(
         json_agg(
           json_build_object('id', r.id, 'name', r.name, 'slug', r.slug)
           ORDER BY r.is_system DESC, r.name ASC
         ) FILTER (WHERE r.id IS NOT NULL),
         '[]'::json
       ) AS roles
     FROM user_account u
     LEFT JOIN rbac_user_role ur ON ur.account_id = u.id
     LEFT JOIN rbac_role r ON r.id = ur.role_id
     WHERE ${where}
     GROUP BY u.id
     ORDER BY u.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  return { users: rows, total: countRes.rows[0].total, page, pageSize };
}

export async function setUserRoles(actor, targetAccountId, roleIds) {
  requireDemo();
  const parsed = z.array(z.string().uuid()).safeParse(roleIds);
  if (!parsed.success) {
    return { ok: false, status: 400, error: "Invalid roles list." };
  }
  if (targetAccountId === actor.account.id) {
    return { ok: false, status: 403, error: "You cannot modify your own roles." };
  }

  const uniqueRoleIds = [...new Set(parsed.data)];
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const {
      rows: [target],
    } = await client.query(
      "SELECT id, name, email FROM user_account WHERE id = $1 FOR UPDATE",
      [targetAccountId],
    );
    if (!target) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "User account not found." };
    }

    const oldRolesRes = await client.query(
      `SELECT r.id, r.name, r.slug FROM rbac_user_role ur
       JOIN rbac_role r ON r.id = ur.role_id WHERE ur.account_id = $1`,
      [targetAccountId],
    );
    const oldRoles = oldRolesRes.rows;
    const wasSuperAdmin = oldRoles.some((r) => r.slug === "super-admin");

    const newRoles = uniqueRoleIds.length
      ? (
          await client.query(
            "SELECT id, name, slug, permissions FROM rbac_role WHERE id = ANY($1::uuid[])",
            [uniqueRoleIds],
          )
        ).rows
      : [];
    if (newRoles.length !== uniqueRoleIds.length) {
      await client.query("ROLLBACK");
      return { ok: false, status: 400, error: "One or more selected roles do not exist." };
    }
    const willBeSuperAdmin = newRoles.some((r) => r.slug === "super-admin");

    if (wasSuperAdmin !== willBeSuperAdmin && !actor.isSuperAdmin) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 403,
        error: "Only a Super Admin can grant or remove the Super Admin role.",
      };
    }

    if (wasSuperAdmin && !willBeSuperAdmin) {
      const superRoleRes = await client.query(
        `SELECT ur.account_id FROM rbac_user_role ur
         JOIN rbac_role r ON r.id = ur.role_id
         WHERE r.slug = 'super-admin' FOR UPDATE`,
      );
      if (superRoleRes.rowCount <= 1) {
        await client.query("ROLLBACK");
        return {
          ok: false,
          status: 400,
          error: "Cannot remove the last remaining Super Admin.",
        };
      }
    }

    await client.query("DELETE FROM rbac_user_role WHERE account_id = $1", [
      targetAccountId,
    ]);
    for (const r of newRoles) {
      await client.query(
        "INSERT INTO rbac_user_role (account_id, role_id, assigned_by) VALUES ($1, $2, $3)",
        [targetAccountId, r.id, actor.account.id],
      );
    }

    const needsSellerProfile = newRoles.some((r) =>
      (r.permissions || []).includes(PERMISSIONS.MANAGE_OWN_PRODUCTS),
    );
    if (needsSellerProfile) {
      await ensureSellerProfileForAccount(client, targetAccountId);
    }

    await logAdminActivity(client, actor, {
      action: "User roles updated",
      entityType: "user_role",
      entityId: targetAccountId,
      oldValue: { email: target.email, roles: oldRoles.map((r) => r.name) },
      newValue: { email: target.email, roles: newRoles.map((r) => r.name) },
    });

    await client.query("COMMIT");
    return { ok: true, roles: newRoles };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function listAdminActivity({
  actorEmail = "",
  action = "",
  entityType = "",
  dateFrom = "",
  dateTo = "",
  page = 1,
  pageSize = 30,
} = {}) {
  const offset = (Math.max(1, page) - 1) * pageSize;
  const params = [];
  const where = ["1=1"];

  if (actorEmail.trim()) {
    params.push(`%${actorEmail.trim().toLowerCase()}%`);
    where.push(`lower(actor_email) LIKE $${params.length}`);
  }
  if (action.trim()) {
    params.push(`%${action.trim().toLowerCase()}%`);
    where.push(`lower(action) LIKE $${params.length}`);
  }
  if (entityType.trim()) {
    params.push(entityType.trim());
    where.push(`entity_type = $${params.length}`);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateFrom.trim())) {
    params.push(dateFrom.trim());
    where.push(`created_at >= $${params.length}::date`);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateTo.trim())) {
    params.push(dateTo.trim());
    where.push(`created_at < ($${params.length}::date + interval '1 day')`);
  }

  const whereSql = where.join(" AND ");
  const countRes = await pool.query(
    `SELECT COUNT(*)::int AS total FROM admin_activity_log WHERE ${whereSql}`,
    params,
  );

  params.push(pageSize, offset);
  const { rows } = await pool.query(
    `SELECT * FROM admin_activity_log
     WHERE ${whereSql}
     ORDER BY created_at DESC, id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  return { entries: rows, total: countRes.rows[0].total, page, pageSize };
}

const SellerComplianceSchema = z.object({
  business_name: z.string().trim().min(2, "Business name is required").max(160),
  full_address: z.string().trim().min(8, "Full business address is required").max(400),
  customer_care_phone: z.string().trim().min(6, "Customer care phone is required").max(40),
  customer_care_email: z.string().trim().email("Valid customer care email required").max(160),
  website: z
    .string()
    .trim()
    .max(240)
    .optional()
    .nullable()
    .refine((v) => !v || /^https?:\/\//i.test(v), "Website must start with http:// or https://"),
  gstin: z.string().trim().max(40).optional().nullable(),
  msme_number: z.string().trim().max(60).optional().nullable(),
});

export async function listSellersForAdmin(actor) {
  const canAll =
    actor.has(PERMISSIONS.MANAGE_ALL_PRODUCTS) || actor.has(PERMISSIONS.MANAGE_USERS_ROLES);
  if (canAll) {
    const { rows } = await pool.query(
      "SELECT * FROM seller ORDER BY kind ASC, name ASC",
    );
    return rows;
  }
  if (actor.account.seller_id) {
    const { rows } = await pool.query("SELECT * FROM seller WHERE id = $1", [
      actor.account.seller_id,
    ]);
    return rows;
  }
  return [];
}

export async function updateSellerCompliance(actor, sellerId, input) {
  requireDemo();
  const canAll =
    actor.has(PERMISSIONS.MANAGE_ALL_PRODUCTS) || actor.has(PERMISSIONS.MANAGE_USERS_ROLES);
  const canOwn = actor.has(PERMISSIONS.MANAGE_OWN_PRODUCTS);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let targetSellerId = sellerId;
    if (!canAll) {
      if (!canOwn) {
        await client.query("ROLLBACK");
        return { ok: false, status: 403, error: "Forbidden." };
      }
      const mySellerId = await ensureSellerProfileForAccount(client, actor.account.id);
      if (targetSellerId !== mySellerId) {
        await client.query("ROLLBACK");
        return { ok: false, status: 403, error: "You can only edit your own seller profile." };
      }
      targetSellerId = mySellerId;
    }

    const parsed = SellerComplianceSchema.safeParse(input);
    if (!parsed.success) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 400,
        error: parsed.error.issues[0]?.message || "Invalid seller profile.",
      };
    }
    const data = parsed.data;
    if (!data.gstin?.trim() && !data.msme_number?.trim()) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 400,
        error: "Either GSTIN or MSME registration number is required.",
      };
    }

    const {
      rows: [existing],
    } = await client.query("SELECT * FROM seller WHERE id = $1 FOR UPDATE", [targetSellerId]);
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Seller not found." };
    }

    const {
      rows: [updated],
    } = await client.query(
      `UPDATE seller
       SET business_name = $2,
           full_address = $3,
           customer_care_phone = $4,
           customer_care_email = $5,
           website = $6,
           gstin = $7,
           msme_number = $8,
           updated_at = now()
       WHERE id = $1
       RETURNING *`,
      [
        targetSellerId,
        data.business_name,
        data.full_address,
        data.customer_care_phone,
        data.customer_care_email,
        data.website?.trim() || null,
        data.gstin?.trim() || null,
        data.msme_number?.trim() || null,
      ],
    );

    await logAdminActivity(client, actor, {
      action: "Seller compliance profile updated",
      entityType: "seller",
      entityId: targetSellerId,
      oldValue: {
        business_name: existing.business_name,
        gstin: existing.gstin,
        msme_number: existing.msme_number,
      },
      newValue: {
        business_name: updated.business_name,
        gstin: updated.gstin,
        msme_number: updated.msme_number,
      },
    });
    await client.query("COMMIT");
    return { ok: true, seller: updated };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
