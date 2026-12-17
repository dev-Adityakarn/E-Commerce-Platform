import { revalidatePath } from "next/cache";
import { z } from "zod";
import { pool, requireDemo } from "./db.mjs";
import { deleteMediaKeys, mediaUrl } from "./media-storage.mjs";
import { logAdminActivity, PERMISSIONS } from "./rbac.mjs";

const BannerSchema = z.object({
  slide_type: z.enum(["big", "pair"]).default("big"),
  internal_name: z.string().trim().min(1, "Internal name is required").max(120),
  alt_text: z.string().trim().min(1, "Alt text is required").max(150, "Alt text max 150 characters"),
  link_url: z.string().trim().max(500).optional().nullable(),
  desktop_image_prefix: z.string().trim().min(1, "Image is required"),
  desktop_widths: z.array(z.coerce.number().int().positive()).min(1),
  mobile_image_prefix: z.string().trim().optional().nullable(),
  mobile_widths: z.array(z.coerce.number().int().positive()).default([]),
  sponsored: z.boolean().default(false),
  right_alt_text: z.string().trim().max(150, "Right alt text max 150 characters").optional().nullable(),
  right_link_url: z.string().trim().max(500).optional().nullable(),
  right_image_prefix: z.string().trim().optional().nullable(),
  right_widths: z.array(z.coerce.number().int().positive()).default([]),
  right_sponsored: z.boolean().default(false),
  visible: z.boolean().default(true),
  starts_at: z.string().trim().optional().nullable(),
  ends_at: z.string().trim().optional().nullable(),
});

const StripItemSchema = z.object({
  category_id: z.string().uuid("Select a valid category"),
  label: z.string().trim().min(1, "Label is required").max(16, "Label max 16 characters"),
  icon: z.string().trim().max(60).optional().nullable(),
  visible: z.boolean().default(true),
});

function parseIstTimestamp(val) {
  if (!val || !String(val).trim()) return null;
  const s = String(val).trim();
  const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(s);
  const iso = hasTz ? s : `${s.length === 16 ? `${s}:00` : s}+05:30`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function normalizeLinkUrl(raw) {
  if (!raw || !String(raw).trim()) return null;
  const s = String(raw).trim();
  if (!s.startsWith("/")) {
    throw Object.assign(new Error("Banner link must be a relative site path starting with '/'."), { status: 400 });
  }
  return s;
}

function bannerKeys(prefix, widths) {
  if (!prefix || !Array.isArray(widths)) return [];
  return widths.map((w) => `${prefix}/w${w}.webp`);
}

function computeBannerStatus(b) {
  if (!b.visible) return "Hidden";
  const now = Date.now();
  if (b.starts_at && new Date(b.starts_at).getTime() > now) return "Scheduled";
  if (b.ends_at && new Date(b.ends_at).getTime() <= now) return "Expired";
  return "Live";
}

function decorateBanner(row) {
  const dWidths = Array.isArray(row.desktop_widths) ? row.desktop_widths : [];
  const mWidths = Array.isArray(row.mobile_widths) ? row.mobile_widths : [];
  const rWidths = Array.isArray(row.right_widths) ? row.right_widths : [];
  const dThumbW = dWidths[0] || 800;
  const mThumbW = mWidths[0] || 800;
  const rThumbW = rWidths[0] || 800;
  return {
    ...row,
    status: computeBannerStatus(row),
    desktop_thumb_url: row.desktop_image_prefix ? mediaUrl(`${row.desktop_image_prefix}/w${dThumbW}.webp`) : null,
    mobile_thumb_url: row.mobile_image_prefix ? mediaUrl(`${row.mobile_image_prefix}/w${mThumbW}.webp`) : null,
    right_thumb_url: row.right_image_prefix ? mediaUrl(`${row.right_image_prefix}/w${rThumbW}.webp`) : null,
  };
}

function validateSlidePayload(d) {
  if (d.slide_type === "big" && (!d.mobile_image_prefix || !d.mobile_widths.length)) {
    return "Phone image (2.5:1) is required for Big banner slides.";
  }
  if (d.slide_type === "pair" && d.visible) {
    if (!d.right_image_prefix || !d.right_widths.length || !d.right_alt_text?.trim()) {
      return "A Two half banners slide can only be made visible when both halves have an image and alt text.";
    }
  }
  return null;
}

export async function listAdminBanners(actor) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_BANNERS_STRIP)) {
    return { ok: false, status: 403, error: "Forbidden." };
  }
  const { rows } = await pool.query(
    `SELECT * FROM home_banner ORDER BY sort_order ASC, created_at ASC`,
  );
  const items = rows.map(decorateBanner);
  const liveCount = items.filter((b) => b.status === "Live").length;
  return {
    ok: true,
    items,
    warnings: {
      tooMany: liveCount > 8 ? `Carousel has ${liveCount} live slides; only the first 8 will be shown.` : null,
    },
  };
}

export async function createAdminBanner(actor, input) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_BANNERS_STRIP)) {
    return { ok: false, status: 403, error: "Forbidden." };
  }
  const parsed = BannerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message || "Invalid slide." };
  }
  const d = parsed.data;
  const slideErr = validateSlidePayload(d);
  if (slideErr) return { ok: false, status: 400, error: slideErr };

  let linkUrl = null;
  let rightLinkUrl = null;
  try {
    linkUrl = normalizeLinkUrl(d.link_url);
    rightLinkUrl = normalizeLinkUrl(d.right_link_url);
  } catch (e) {
    return { ok: false, status: 400, error: e.message };
  }
  const startsAt = parseIstTimestamp(d.starts_at);
  const endsAt = parseIstTimestamp(d.ends_at);
  if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
    return { ok: false, status: 400, error: "End time must be after start time." };
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [maxRow] } = await client.query(
      "SELECT COALESCE(MAX(sort_order), 0)::int AS m FROM home_banner",
    );
    const { rows: [created] } = await client.query(
      `INSERT INTO home_banner (
         row_type, slide_type, internal_name, alt_text, link_url,
         desktop_image_prefix, desktop_widths, mobile_image_prefix, mobile_widths,
         sponsored, right_alt_text, right_link_url, right_image_prefix, right_widths, right_sponsored,
         visible, sort_order, starts_at, ends_at, mobile_is_legacy_2_1
       ) VALUES ('main',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,false)
       RETURNING *`,
      [
        d.slide_type,
        d.internal_name,
        d.alt_text,
        linkUrl,
        d.desktop_image_prefix,
        d.desktop_widths,
        d.slide_type === "big" ? d.mobile_image_prefix || null : null,
        d.slide_type === "big" ? d.mobile_widths || [] : [],
        d.sponsored,
        d.slide_type === "pair" ? d.right_alt_text || null : null,
        d.slide_type === "pair" ? rightLinkUrl : null,
        d.slide_type === "pair" ? d.right_image_prefix || null : null,
        d.slide_type === "pair" ? d.right_widths || [] : [],
        d.slide_type === "pair" ? d.right_sponsored : false,
        d.visible,
        (maxRow?.m || 0) + 1,
        startsAt,
        endsAt,
      ],
    );
    await logAdminActivity(client, actor, {
      action: `Created ${d.slide_type} slide "${d.internal_name}"`,
      entityType: "home_banner",
      entityId: created.id,
      newValue: created,
    });
    await client.query("COMMIT");
    revalidatePath("/");
    return { ok: true, status: 201, banner: decorateBanner(created) };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function updateAdminBanner(actor, id, input) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_BANNERS_STRIP)) {
    return { ok: false, status: 403, error: "Forbidden." };
  }
  const parsed = BannerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message || "Invalid slide." };
  }
  const d = parsed.data;
  const slideErr = validateSlidePayload(d);
  if (slideErr) return { ok: false, status: 400, error: slideErr };

  let linkUrl = null;
  let rightLinkUrl = null;
  try {
    linkUrl = normalizeLinkUrl(d.link_url);
    rightLinkUrl = normalizeLinkUrl(d.right_link_url);
  } catch (e) {
    return { ok: false, status: 400, error: e.message };
  }
  const startsAt = parseIstTimestamp(d.starts_at);
  const endsAt = parseIstTimestamp(d.ends_at);
  if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
    return { ok: false, status: 400, error: "End time must be after start time." };
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [existing] } = await client.query("SELECT * FROM home_banner WHERE id = $1 FOR UPDATE", [id]);
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Slide not found." };
    }
    const mobileChanged = existing.mobile_image_prefix !== (d.slide_type === "big" ? d.mobile_image_prefix || null : null);
    const { rows: [updated] } = await client.query(
      `UPDATE home_banner SET
         slide_type = $2, internal_name = $3, alt_text = $4, link_url = $5,
         desktop_image_prefix = $6, desktop_widths = $7,
         mobile_image_prefix = $8, mobile_widths = $9,
         sponsored = $10,
         right_alt_text = $11, right_link_url = $12, right_image_prefix = $13, right_widths = $14, right_sponsored = $15,
         visible = $16, starts_at = $17, ends_at = $18,
         mobile_is_legacy_2_1 = CASE WHEN $19 THEN false ELSE mobile_is_legacy_2_1 END,
         updated_at = now()
       WHERE id = $1 RETURNING *`,
      [
        id,
        d.slide_type,
        d.internal_name,
        d.alt_text,
        linkUrl,
        d.desktop_image_prefix,
        d.desktop_widths,
        d.slide_type === "big" ? d.mobile_image_prefix || null : null,
        d.slide_type === "big" ? d.mobile_widths || [] : [],
        d.sponsored,
        d.slide_type === "pair" ? d.right_alt_text || null : null,
        d.slide_type === "pair" ? rightLinkUrl : null,
        d.slide_type === "pair" ? d.right_image_prefix || null : null,
        d.slide_type === "pair" ? d.right_widths || [] : [],
        d.slide_type === "pair" ? d.right_sponsored : false,
        d.visible,
        startsAt,
        endsAt,
        mobileChanged,
      ],
    );
    await logAdminActivity(client, actor, {
      action: `Updated ${d.slide_type} slide "${d.internal_name}"`,
      entityType: "home_banner",
      entityId: id,
      oldValue: existing,
      newValue: updated,
    });
    await client.query("COMMIT");

    const oldKeys = [];
    if (existing.desktop_image_prefix !== updated.desktop_image_prefix) {
      oldKeys.push(...bannerKeys(existing.desktop_image_prefix, existing.desktop_widths));
    }
    if (existing.mobile_image_prefix && existing.mobile_image_prefix !== updated.mobile_image_prefix) {
      oldKeys.push(...bannerKeys(existing.mobile_image_prefix, existing.mobile_widths));
    }
    if (existing.right_image_prefix && existing.right_image_prefix !== updated.right_image_prefix) {
      oldKeys.push(...bannerKeys(existing.right_image_prefix, existing.right_widths));
    }
    if (oldKeys.length) {
      await deleteMediaKeys(oldKeys);
    }

    revalidatePath("/");
    return { ok: true, status: 200, banner: decorateBanner(updated) };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function reorderAdminBanners(actor, orderedIds) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_BANNERS_STRIP)) {
    return { ok: false, status: 403, error: "Forbidden." };
  }
  const ids = Array.isArray(orderedIds) ? orderedIds : [];
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (let i = 0; i < ids.length; i++) {
      await client.query(
        "UPDATE home_banner SET sort_order = $1, updated_at = now() WHERE id = $2",
        [i + 1, ids[i]],
      );
    }
    await logAdminActivity(client, actor, {
      action: "Reordered carousel slides",
      entityType: "home_banner",
      newValue: { orderedIds: ids },
    });
    await client.query("COMMIT");
    revalidatePath("/");
    return { ok: true, status: 200 };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteAdminBanner(actor, id) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_BANNERS_STRIP)) {
    return { ok: false, status: 403, error: "Forbidden." };
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [existing] } = await client.query("DELETE FROM home_banner WHERE id = $1 RETURNING *", [id]);
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Slide not found." };
    }
    await logAdminActivity(client, actor, {
      action: `Deleted ${existing.slide_type} slide "${existing.internal_name}"`,
      entityType: "home_banner",
      entityId: id,
      oldValue: existing,
    });
    await client.query("COMMIT");

    const keys = [
      ...bannerKeys(existing.desktop_image_prefix, existing.desktop_widths),
      ...bannerKeys(existing.mobile_image_prefix, existing.mobile_widths),
      ...bannerKeys(existing.right_image_prefix, existing.right_widths),
    ];
    if (keys.length) {
      await deleteMediaKeys(keys);
    }

    revalidatePath("/");
    return { ok: true, status: 200 };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function listAdminCategoryStrip(actor) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_BANNERS_STRIP)) {
    return { ok: false, status: 403, error: "Forbidden." };
  }
  const { rows } = await pool.query(
    `SELECT s.*, c.name AS category_name, c.slug AS category_slug, c.category_number,
            c.visible AS category_visible, c.deleted_at AS category_deleted_at
     FROM home_category_strip s
     JOIN market_category c ON c.id = s.category_id
     ORDER BY s.sort_order ASC, s.created_at ASC`,
  );
  return {
    ok: true,
    items: rows.map((r) => ({
      ...r,
      category_hidden_or_deleted: !r.category_visible || Boolean(r.category_deleted_at),
    })),
  };
}

export async function createAdminStripItem(actor, input) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_BANNERS_STRIP)) {
    return { ok: false, status: 403, error: "Forbidden." };
  }
  const parsed = StripItemSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message || "Invalid strip item." };
  }
  const d = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [cat] } = await client.query(
      "SELECT id, name, icon, visible, deleted_at FROM market_category WHERE id = $1",
      [d.category_id],
    );
    if (!cat || cat.deleted_at || !cat.visible) {
      await client.query("ROLLBACK");
      return { ok: false, status: 400, error: "Selected category must be visible and active." };
    }
    const { rows: [maxRow] } = await client.query(
      "SELECT COALESCE(MAX(sort_order), 0)::int AS m FROM home_category_strip",
    );
    const { rows: [created] } = await client.query(
      `INSERT INTO home_category_strip (category_id, label, icon, visible, sort_order)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [d.category_id, d.label, d.icon || cat.icon || null, d.visible, (maxRow?.m || 0) + 1],
    );
    await logAdminActivity(client, actor, {
      action: `Added category strip item "${d.label}"`,
      entityType: "home_category_strip",
      entityId: created.id,
      newValue: created,
    });
    await client.query("COMMIT");
    revalidatePath("/");
    return { ok: true, status: 201, item: created };
  } catch (err) {
    await client.query("ROLLBACK");
    if (err.code === "23505") {
      return { ok: false, status: 409, error: "This category is already in the strip." };
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function updateAdminStripItem(actor, id, input) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_BANNERS_STRIP)) {
    return { ok: false, status: 403, error: "Forbidden." };
  }
  const parsed = StripItemSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message || "Invalid strip item." };
  }
  const d = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [existing] } = await client.query("SELECT * FROM home_category_strip WHERE id = $1 FOR UPDATE", [id]);
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Strip item not found." };
    }
    const { rows: [updated] } = await client.query(
      `UPDATE home_category_strip SET category_id = $2, label = $3, icon = $4, visible = $5, updated_at = now()
       WHERE id = $1 RETURNING *`,
      [id, d.category_id, d.label, d.icon || null, d.visible],
    );
    await logAdminActivity(client, actor, {
      action: `Updated category strip item "${d.label}"`,
      entityType: "home_category_strip",
      entityId: id,
      oldValue: existing,
      newValue: updated,
    });
    await client.query("COMMIT");
    revalidatePath("/");
    return { ok: true, status: 200, item: updated };
  } catch (err) {
    await client.query("ROLLBACK");
    if (err.code === "23505") {
      return { ok: false, status: 409, error: "This category is already in the strip." };
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function reorderAdminStripItems(actor, orderedIds) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_BANNERS_STRIP)) {
    return { ok: false, status: 403, error: "Forbidden." };
  }
  const ids = Array.isArray(orderedIds) ? orderedIds : [];
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (let i = 0; i < ids.length; i++) {
      await client.query(
        "UPDATE home_category_strip SET sort_order = $1, updated_at = now() WHERE id = $2",
        [i + 1, ids[i]],
      );
    }
    await logAdminActivity(client, actor, {
      action: "Reordered category strip items",
      entityType: "home_category_strip",
      newValue: { orderedIds: ids },
    });
    await client.query("COMMIT");
    revalidatePath("/");
    return { ok: true, status: 200 };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteAdminStripItem(actor, id) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_BANNERS_STRIP)) {
    return { ok: false, status: 403, error: "Forbidden." };
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [existing] } = await client.query("DELETE FROM home_category_strip WHERE id = $1 RETURNING *", [id]);
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Strip item not found." };
    }
    await logAdminActivity(client, actor, {
      action: `Deleted category strip item "${existing.label}"`,
      entityType: "home_category_strip",
      entityId: id,
      oldValue: existing,
    });
    await client.query("COMMIT");
    revalidatePath("/");
    return { ok: true, status: 200 };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
