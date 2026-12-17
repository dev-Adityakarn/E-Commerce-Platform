import Link from "next/link";
import { pool } from "../../lib/db.mjs";
import { getActorContext, PERMISSIONS } from "../../lib/rbac.mjs";
import {
  isIndexingEnabled,
  isR2Configured,
  isSmtpConfigured,
} from "../../lib/site-config.mjs";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const actor = await getActorContext();
  if (!actor || !actor.isStaff) return null;

  const canAllProducts =
    actor.has(PERMISSIONS.MANAGE_ALL_PRODUCTS) ||
    actor.has(PERMISSIONS.APPROVE_PRODUCTS);
  const canOwnProducts = actor.has(PERMISSIONS.MANAGE_OWN_PRODUCTS);

  const indexingEnabled = isIndexingEnabled();
  const smtpOk = isSmtpConfigured();
  const r2Ok = isR2Configured();
  const isProd = process.env.NODE_ENV === "production";

  const [catStats, groupStats, prodStats, userStats] = await Promise.all([
    actor.has(PERMISSIONS.MANAGE_CATEGORIES)
      ? pool.query(
          `SELECT
             COUNT(*) FILTER (WHERE deleted_at IS NULL)::int AS total,
             COUNT(*) FILTER (WHERE deleted_at IS NULL AND visible)::int AS visible
           FROM market_category`,
        )
      : null,
    actor.has(PERMISSIONS.MANAGE_HOME_GROUPS)
      ? pool.query("SELECT COUNT(*)::int AS total FROM home_page_group")
      : null,
    canAllProducts
      ? pool.query(
          `SELECT
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE status = 'Live')::int AS live,
             COUNT(*) FILTER (WHERE status = 'Pending review')::int AS pending,
             COUNT(*) FILTER (WHERE status = 'Draft')::int AS draft,
             COUNT(*) FILTER (WHERE status = 'Rejected')::int AS rejected
           FROM product`,
        )
      : canOwnProducts
        ? pool.query(
            `SELECT
               COUNT(*)::int AS total,
               COUNT(*) FILTER (WHERE status = 'Live')::int AS live,
               COUNT(*) FILTER (WHERE status = 'Pending review')::int AS pending,
               COUNT(*) FILTER (WHERE status = 'Draft')::int AS draft,
               COUNT(*) FILTER (WHERE status = 'Rejected')::int AS rejected
             FROM product
             WHERE seller_id = $1 OR created_by = $2`,
            [actor.account.seller_id || "__none__", actor.account.id],
          )
        : null,
    actor.has(PERMISSIONS.MANAGE_USERS_ROLES)
      ? pool.query("SELECT COUNT(*)::int AS total FROM user_account")
      : null,
  ]);

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 24 }}>Dashboard</h1>
          <p style={{ margin: "4px 0 0", color: "#5c574f", fontSize: 14 }}>
            Signed in as <strong>{actor.account.name}</strong> (
            {actor.roles.map((r: { name: string }) => r.name).join(", ")})
          </p>
        </div>
      </div>

      {!indexingEnabled ? (
        <div className="admin-banner-warn" role="status">
          <strong>Indexing is OFF:</strong>{" "}
          <span>
            <code>ALLOW_INDEXING</code> is not set to <code>true</code>. All storefront
            pages return <code>noindex</code> and <code>/robots.txt</code> disallows all
            crawlers.
          </span>
        </div>
      ) : null}

      {isProd && !smtpOk ? (
        <div className="admin-banner-warn" role="status">
          <strong>Email (SMTP) is not configured:</strong>{" "}
          <span>
            Production password reset emails are currently suppressed. Configure{" "}
            <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USER</code>,{" "}
            <code>SMTP_PASS</code>, and <code>EMAIL_FROM</code>.
          </span>
        </div>
      ) : null}

      {!r2Ok ? (
        <div className="admin-banner-warn" role="status">
          <strong>R2 Image Storage not configured:</strong>{" "}
          <span>
            Product and category image uploads require <code>R2_*</code> and{" "}
            <code>IMAGE_BASE_URL</code> in environment variables.
          </span>
        </div>
      ) : null}

      <div className="admin-grid-kpi">
        {catStats ? (
          <div className="admin-card">
            <div style={{ fontSize: 12, color: "#6e6a63", fontWeight: 600 }}>
              CATEGORIES
            </div>
            <div style={{ fontSize: 28, fontWeight: 700, margin: "6px 0" }}>
              {catStats.rows[0].total}
            </div>
            <div style={{ fontSize: 13, color: "#5c574f", marginBottom: 12 }}>
              {catStats.rows[0].visible} visible on storefront
            </div>
            <Link href="/admin/categories" className="admin-btn admin-btn-sm">
              Manage categories
            </Link>
          </div>
        ) : null}

        {groupStats ? (
          <div className="admin-card">
            <div style={{ fontSize: 12, color: "#6e6a63", fontWeight: 600 }}>
              HOME PAGE GROUPS
            </div>
            <div style={{ fontSize: 28, fontWeight: 700, margin: "6px 0" }}>
              {groupStats.rows[0].total}
            </div>
            <div style={{ fontSize: 13, color: "#5c574f", marginBottom: 12 }}>
              Ordered home sections
            </div>
            <Link href="/admin/groups" className="admin-btn admin-btn-sm">
              Manage groups
            </Link>
          </div>
        ) : null}

        {prodStats ? (
          <div className="admin-card">
            <div style={{ fontSize: 12, color: "#6e6a63", fontWeight: 600 }}>
              {canAllProducts ? "ALL PRODUCTS" : "YOUR PRODUCTS"}
            </div>
            <div style={{ fontSize: 28, fontWeight: 700, margin: "6px 0" }}>
              {prodStats.rows[0].total}
            </div>
            <div style={{ fontSize: 13, color: "#5c574f", marginBottom: 12 }}>
              {prodStats.rows[0].live} Live · {prodStats.rows[0].pending} Pending ·{" "}
              {prodStats.rows[0].rejected} Rejected
            </div>
            <Link href="/admin/products" className="admin-btn admin-btn-sm">
              Open products
            </Link>
          </div>
        ) : null}

        {userStats ? (
          <div className="admin-card">
            <div style={{ fontSize: 12, color: "#6e6a63", fontWeight: 600 }}>
              REGISTERED ACCOUNTS
            </div>
            <div style={{ fontSize: 28, fontWeight: 700, margin: "6px 0" }}>
              {userStats.rows[0].total}
            </div>
            <div style={{ fontSize: 13, color: "#5c574f", marginBottom: 12 }}>
              Customers, sellers, and staff
            </div>
            <Link href="/admin/users" className="admin-btn admin-btn-sm">
              Users & roles
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}
