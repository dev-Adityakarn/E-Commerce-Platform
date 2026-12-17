import "./admin.css";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getActorContext } from "../../lib/rbac.mjs";
import { getSiteName, SITE_LOGO_PATH } from "../../lib/site-config.mjs";
import { AdminShell } from "./admin-shell";

export const metadata: Metadata = {
  title: `Admin | ${getSiteName()}`,
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await getActorContext();
  if (!actor) {
    redirect("/login?next=/admin");
  }

  if (!actor.isStaff) {
    return (
      <main
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          background: "var(--bg, #f6f4f0)",
        }}
      >
        <div
          className="admin-card"
          style={{ maxWidth: 460, width: "100%", textAlign: "center" }}
        >
          <h1 style={{ marginTop: 0, fontSize: 22 }}>403 — Access denied</h1>
          <p style={{ color: "#5c574f", fontSize: 14, lineHeight: 1.5 }}>
            Your account ({actor.account.email}) does not have administrator or seller
            panel permissions.
          </p>
          <Link href="/" className="admin-btn admin-btn-primary">
            Return to storefront
          </Link>
        </div>
      </main>
    );
  }

  return (
    <AdminShell
      siteName={getSiteName()}
      logoPath={SITE_LOGO_PATH}
      userName={actor.account.name}
      userEmail={actor.account.email}
      roleNames={actor.roles.map((r: { name: string }) => r.name)}
      permissions={Array.from(actor.permissions) as string[]}
    >
      {children}
    </AdminShell>
  );
}
