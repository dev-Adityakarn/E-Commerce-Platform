import Link from "next/link";

export function ForbiddenCard({ section }: { section: string }) {
  return (
    <div className="admin-card" style={{ maxWidth: 520 }}>
      <h1 style={{ marginTop: 0, fontSize: 20 }}>403 — Access restricted</h1>
      <p style={{ color: "#5c574f", fontSize: 14 }}>
        Your role does not grant permission to access <strong>{section}</strong>.
      </p>
      <Link href="/admin" className="admin-btn admin-btn-primary">
        Back to Dashboard
      </Link>
    </div>
  );
}
