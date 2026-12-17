import { revalidatePath } from "next/cache";
import { z } from "zod";
import { pool, requireDemo } from "./db.mjs";
import { logAdminActivity, PERMISSIONS } from "./rbac.mjs";
import { invalidateSearchCaches, refreshAllLiveSearchIndexes } from "./search-engine.mjs";

const SynonymSchema = z.object({
  id: z.string().uuid().optional().nullable(),
  group_label: z.string().trim().min(2, "Group label is required").max(120),
  terms: z
    .array(z.string().trim().min(1).max(100))
    .min(2, "Provide at least 2 synonym terms")
    .max(30),
});

const CorrectionSchema = z.object({
  id: z.string().uuid().optional().nullable(),
  wrong_term: z.string().trim().min(1, "Misspelled term is required").max(80),
  corrected_term: z.string().trim().min(1, "Corrected term is required").max(80),
});

function revalidateSearchRoutes() {
  invalidateSearchCaches();
  try {
    revalidatePath("/search");
    revalidatePath("/admin/search");
  } catch {
    // Safe outside request context.
  }
}

export async function getSearchSettings() {
  const [synRes, corrRes] = await Promise.all([
    pool.query("SELECT * FROM search_synonym ORDER BY group_label ASC"),
    pool.query("SELECT * FROM search_correction ORDER BY lower(wrong_term) ASC"),
  ]);
  return {
    synonyms: synRes.rows,
    corrections: corrRes.rows,
  };
}

export async function upsertSynonymGroup(actor, input) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_SEARCH_SETTINGS)) {
    return { ok: false, status: 403, error: "Forbidden." };
  }
  const parsed = SynonymSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message || "Invalid synonym group." };
  }
  const data = parsed.data;
  const uniqueTerms = [...new Set(data.terms.map((t) => t.trim()).filter(Boolean))];
  if (uniqueTerms.length < 2) {
    return { ok: false, status: 400, error: "Provide at least 2 distinct terms." };
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let row;
    let action;
    let oldVal = null;
    if (data.id) {
      const {
        rows: [prev],
      } = await client.query("SELECT * FROM search_synonym WHERE id = $1 FOR UPDATE", [data.id]);
      if (!prev) {
        await client.query("ROLLBACK");
        return { ok: false, status: 404, error: "Synonym group not found." };
      }
      oldVal = { group_label: prev.group_label, terms: prev.terms };
      row = (
        await client.query(
          `UPDATE search_synonym SET group_label = $2, terms = $3, updated_at = now()
           WHERE id = $1 RETURNING *`,
          [data.id, data.group_label, uniqueTerms],
        )
      ).rows[0];
      action = "Search synonym updated";
    } else {
      row = (
        await client.query(
          "INSERT INTO search_synonym (group_label, terms) VALUES ($1, $2) RETURNING *",
          [data.group_label, uniqueTerms],
        )
      ).rows[0];
      action = "Search synonym created";
    }

    await logAdminActivity(client, actor, {
      action,
      entityType: "search_synonym",
      entityId: row.id,
      oldValue: oldVal,
      newValue: { group_label: row.group_label, terms: row.terms },
    });
    await refreshAllLiveSearchIndexes(client);
    await client.query("COMMIT");
    revalidateSearchRoutes();
    return { ok: true, synonym: row };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteSynonymGroup(actor, id) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_SEARCH_SETTINGS)) {
    return { ok: false, status: 403, error: "Forbidden." };
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const {
      rows: [existing],
    } = await client.query("SELECT * FROM search_synonym WHERE id = $1 FOR UPDATE", [id]);
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Synonym group not found." };
    }
    await client.query("DELETE FROM search_synonym WHERE id = $1", [id]);
    await logAdminActivity(client, actor, {
      action: "Search synonym deleted",
      entityType: "search_synonym",
      entityId: id,
      oldValue: { group_label: existing.group_label, terms: existing.terms },
      newValue: null,
    });
    await refreshAllLiveSearchIndexes(client);
    await client.query("COMMIT");
    revalidateSearchRoutes();
    return { ok: true };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function upsertCorrection(actor, input) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_SEARCH_SETTINGS)) {
    return { ok: false, status: 403, error: "Forbidden." };
  }
  const parsed = CorrectionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message || "Invalid correction." };
  }
  const wrong = parsed.data.wrong_term.trim();
  const corrected = parsed.data.corrected_term.trim();
  if (wrong.toLowerCase() === corrected.toLowerCase()) {
    return { ok: false, status: 400, error: "Wrong and corrected terms must differ." };
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let row;
    let action;
    let oldVal = null;
    if (parsed.data.id) {
      const {
        rows: [prev],
      } = await client.query("SELECT * FROM search_correction WHERE id = $1 FOR UPDATE", [
        parsed.data.id,
      ]);
      if (!prev) {
        await client.query("ROLLBACK");
        return { ok: false, status: 404, error: "Correction not found." };
      }
      oldVal = { wrong_term: prev.wrong_term, corrected_term: prev.corrected_term };
      row = (
        await client.query(
          "UPDATE search_correction SET wrong_term = $2, corrected_term = $3 WHERE id = $1 RETURNING *",
          [parsed.data.id, wrong, corrected],
        )
      ).rows[0];
      action = "Search correction updated";
    } else {
      row = (
        await client.query(
          `INSERT INTO search_correction (wrong_term, corrected_term)
           VALUES ($1, $2)
           ON CONFLICT (lower(trim(wrong_term)))
           DO UPDATE SET corrected_term = EXCLUDED.corrected_term
           RETURNING *`,
          [wrong, corrected],
        )
      ).rows[0];
      action = "Search correction saved";
    }

    await logAdminActivity(client, actor, {
      action,
      entityType: "search_correction",
      entityId: row.id,
      oldValue: oldVal,
      newValue: { wrong_term: row.wrong_term, corrected_term: row.corrected_term },
    });
    await client.query("COMMIT");
    revalidateSearchRoutes();
    return { ok: true, correction: row };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteCorrection(actor, id) {
  requireDemo();
  if (!actor.has(PERMISSIONS.MANAGE_SEARCH_SETTINGS)) {
    return { ok: false, status: 403, error: "Forbidden." };
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const {
      rows: [existing],
    } = await client.query("SELECT * FROM search_correction WHERE id = $1 FOR UPDATE", [id]);
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Correction not found." };
    }
    await client.query("DELETE FROM search_correction WHERE id = $1", [id]);
    await logAdminActivity(client, actor, {
      action: "Search correction deleted",
      entityType: "search_correction",
      entityId: id,
      oldValue: { wrong_term: existing.wrong_term, corrected_term: existing.corrected_term },
      newValue: null,
    });
    await client.query("COMMIT");
    revalidateSearchRoutes();
    return { ok: true };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function getSearchReports(actor, days = 7) {
  if (!actor.has(PERMISSIONS.MANAGE_SEARCH_SETTINGS)) {
    return { ok: false, status: 403, error: "Forbidden." };
  }
  const windowDays = Number(days) === 30 ? 30 : 7;

  const [topRes, zeroRes, zeroClickRes] = await Promise.all([
    pool.query(
      `SELECT normalized_query AS query,
              COUNT(*)::int AS searches,
              ROUND(AVG(result_count))::int AS avg_results,
              COUNT(clicked_product_id)::int AS clicks
       FROM search_query_log
       WHERE created_at >= now() - make_interval(days => $1)
       GROUP BY normalized_query
       ORDER BY searches DESC, normalized_query ASC
       LIMIT 50`,
      [windowDays],
    ),
    pool.query(
      `SELECT normalized_query AS query,
              COUNT(*)::int AS searches,
              MAX(created_at) AS last_searched_at
       FROM search_query_log
       WHERE created_at >= now() - make_interval(days => $1)
         AND result_count = 0
       GROUP BY normalized_query
       ORDER BY searches DESC, last_searched_at DESC
       LIMIT 50`,
      [windowDays],
    ),
    pool.query(
      `SELECT normalized_query AS query,
              COUNT(*)::int AS searches,
              ROUND(AVG(result_count))::int AS avg_results,
              MAX(created_at) AS last_searched_at
       FROM search_query_log
       WHERE created_at >= now() - make_interval(days => $1)
         AND result_count > 0
       GROUP BY normalized_query
       HAVING COUNT(clicked_product_id) = 0
       ORDER BY searches DESC, last_searched_at DESC
       LIMIT 50`,
      [windowDays],
    ),
  ]);

  return {
    ok: true,
    days: windowDays,
    topSearches: topRes.rows,
    zeroResultSearches: zeroRes.rows,
    zeroClickSearches: zeroClickRes.rows,
  };
}
