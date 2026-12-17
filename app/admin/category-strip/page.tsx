import { listAdminCategoryStrip } from "../../../lib/admin-home-merchandising.mjs";
import { pool } from "../../../lib/db.mjs";
import { getActorContext, PERMISSIONS } from "../../../lib/rbac.mjs";
import { ForbiddenCard } from "../components/forbidden-card";
import { StripClient } from "./strip-client";

export const dynamic = "force-dynamic";

export default async function AdminCategoryStripPage() {
  const actor = await getActorContext();
  if (!actor) return null;
  if (!actor.has(PERMISSIONS.MANAGE_BANNERS_STRIP)) {
    return <ForbiddenCard section="Category Strip" />;
  }

  const [stripRes, catRes] = await Promise.all([
    listAdminCategoryStrip(actor),
    pool.query(
      `WITH RECURSIVE tree AS (
         SELECT id, name, icon, parent, visible, deleted_at, name::text AS path
         FROM market_category
         WHERE parent IS NULL AND deleted_at IS NULL
         UNION ALL
         SELECT c.id, c.name, c.icon, c.parent, c.visible, c.deleted_at, t.path || ' > ' || c.name
         FROM market_category c
         JOIN tree t ON c.parent = t.id
         WHERE c.deleted_at IS NULL
       )
       SELECT id, name, icon, path
       FROM tree
       WHERE visible = true
       ORDER BY path ASC`,
    ),
  ]);

  return (
    <StripClient
      initialItems={(stripRes.ok && stripRes.items ? stripRes.items : []) as never[]}
      visibleCategories={catRes.rows}
    />
  );
}
