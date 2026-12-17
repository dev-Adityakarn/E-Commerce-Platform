import { revalidatePath } from "next/cache";
import { z } from "zod";
import { pool, requireDemo } from "./db.mjs";
import { logAdminActivity } from "./rbac.mjs";

const GroupSchema = z.object({
  name: z.string().trim().min(2, "Group name must be at least 2 characters").max(80),
  sort_order: z.coerce.number().int().min(0).max(10000).optional(),
});

function revalidateHomeAndAdmin() {
  try {
    revalidatePath("/");
    revalidatePath("/categories");
    revalidatePath("/admin/groups");
  } catch {
    // Safe when executed outside Next request lifecycle.
  }
}

export async function listHomeGroups() {
  const { rows } = await pool.query(
    `SELECT g.id, g.name, g.sort_order, g.created_at,
       COUNT(c.id)::int AS category_count
     FROM home_page_group g
     LEFT JOIN market_category c
       ON c.group_id = g.id AND c.level = 1 AND c.deleted_at IS NULL
     GROUP BY g.id
     ORDER BY g.sort_order ASC, g.name ASC`,
  );
  return rows;
}

export async function createHomeGroup(actor, input) {
  requireDemo();
  const parsed = GroupSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message || "Invalid group." };
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const dup = await client.query(
      "SELECT 1 FROM home_page_group WHERE lower(name) = lower($1)",
      [parsed.data.name],
    );
    if (dup.rowCount) {
      await client.query("ROLLBACK");
      return { ok: false, status: 409, error: "A home page group with that name already exists." };
    }
    const maxOrder = (
      await client.query("SELECT COALESCE(MAX(sort_order), 0)::int AS m FROM home_page_group")
    ).rows[0].m;
    const sortOrder = parsed.data.sort_order ?? maxOrder + 1;
    const {
      rows: [created],
    } = await client.query(
      "INSERT INTO home_page_group (name, sort_order) VALUES ($1, $2) RETURNING *",
      [parsed.data.name, sortOrder],
    );
    await logAdminActivity(client, actor, {
      action: "Home group created",
      entityType: "home_page_group",
      entityId: created.id,
      oldValue: null,
      newValue: created,
    });
    await client.query("COMMIT");
    revalidateHomeAndAdmin();
    return { ok: true, group: created };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function updateHomeGroup(actor, groupId, input) {
  requireDemo();
  const parsed = GroupSchema.partial().safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message || "Invalid group." };
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const {
      rows: [existing],
    } = await client.query(
      "SELECT * FROM home_page_group WHERE id = $1 FOR UPDATE",
      [groupId],
    );
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Group not found." };
    }

    const nextName = parsed.data.name ?? existing.name;
    const nextOrder = parsed.data.sort_order ?? existing.sort_order;
    const dup = await client.query(
      "SELECT 1 FROM home_page_group WHERE lower(name) = lower($1) AND id <> $2",
      [nextName, groupId],
    );
    if (dup.rowCount) {
      await client.query("ROLLBACK");
      return { ok: false, status: 409, error: "Another group already uses that name." };
    }

    const {
      rows: [updated],
    } = await client.query(
      "UPDATE home_page_group SET name = $2, sort_order = $3 WHERE id = $1 RETURNING *",
      [groupId, nextName, nextOrder],
    );
    await logAdminActivity(client, actor, {
      action: "Home group updated",
      entityType: "home_page_group",
      entityId: groupId,
      oldValue: existing,
      newValue: updated,
    });
    await client.query("COMMIT");
    revalidateHomeAndAdmin();
    return { ok: true, group: updated };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function reorderHomeGroups(actor, orderedIds) {
  requireDemo();
  const schema = z.array(z.string().uuid()).min(1);
  const parsed = schema.safeParse(orderedIds);
  if (!parsed.success) {
    return { ok: false, status: 400, error: "Invalid group order payload." };
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: before } = await client.query(
      "SELECT id, name, sort_order FROM home_page_group ORDER BY sort_order ASC",
    );
    for (let i = 0; i < parsed.data.length; i++) {
      await client.query(
        "UPDATE home_page_group SET sort_order = $2 WHERE id = $1",
        [parsed.data[i], i + 1],
      );
    }
    const { rows: after } = await client.query(
      "SELECT id, name, sort_order FROM home_page_group ORDER BY sort_order ASC",
    );
    await logAdminActivity(client, actor, {
      action: "Home groups reordered",
      entityType: "home_page_group",
      entityId: "all",
      oldValue: before,
      newValue: after,
    });
    await client.query("COMMIT");
    revalidateHomeAndAdmin();
    return { ok: true, groups: after };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteHomeGroup(actor, groupId) {
  requireDemo();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const {
      rows: [existing],
    } = await client.query(
      "SELECT * FROM home_page_group WHERE id = $1 FOR UPDATE",
      [groupId],
    );
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Group not found." };
    }
    const inUse = await client.query(
      "SELECT count(*)::int AS cnt FROM market_category WHERE group_id = $1 AND deleted_at IS NULL",
      [groupId],
    );
    if (inUse.rows[0].cnt > 0) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        error: `Cannot delete "${existing.name}" while ${inUse.rows[0].cnt} categories belong to it.`,
      };
    }

    await client.query("DELETE FROM home_page_group WHERE id = $1", [groupId]);
    await logAdminActivity(client, actor, {
      action: "Home group deleted",
      entityType: "home_page_group",
      entityId: groupId,
      oldValue: existing,
      newValue: null,
    });
    await client.query("COMMIT");
    revalidateHomeAndAdmin();
    return { ok: true };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
