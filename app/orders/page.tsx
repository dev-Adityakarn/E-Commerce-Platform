import Link from "next/link";
import { redirect } from "next/navigation";
import { money } from "../../lib/en";
import { getAccountOrders, getViewerState } from "../../lib/viewer.mjs";
import { Shell } from "../cart/order-view";

export const metadata = {
  title: "Your Orders",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function OrdersListPage() {
  const viewer = await getViewerState();
  if (!viewer.account) {
    redirect("/login?next=/orders");
  }

  const orders = await getAccountOrders(viewer.account.id);

  return (
    <Shell>
      <div style={{ maxWidth: 860, margin: "0 auto" }}>
        <p className="eyebrow">Order history</p>
        <h1 style={{ marginTop: 0 }}>Your Orders</h1>
        <p style={{ color: "var(--ink-muted)", fontSize: 14 }}>
          Orders placed while signed in as {viewer.account.email}.
        </p>

        {orders.length === 0 ? (
          <div className="auth-card" style={{ maxWidth: "none" }}>
            <p style={{ margin: "0 0 12px" }}>You have not placed any orders while signed in yet.</p>
            <Link href="/" className="btn-secondary-link">
              Continue shopping
            </Link>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {orders.map((ord) => (
              <div key={ord.id} className="parcel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>
                    Order #{String(ord.id).slice(0, 8)}
                  </div>
                  <div style={{ fontSize: 13, color: "var(--ink-muted)", marginTop: 3 }}>
                    Placed {new Date(ord.placed_at).toLocaleDateString("en-IN")} · {ord.total_units}{" "}
                    item{ord.total_units === 1 ? "" : "s"} · Stage: {ord.stage}
                  </div>
                  <div style={{ fontSize: 13, marginTop: 4 }}>
                    {(ord.item_titles || []).join(", ")}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>
                    {money(ord.total_paise)}
                  </div>
                  <Link href={`/orders/${ord.id}`} className="btn-secondary-link" style={{ marginTop: 6, display: "inline-block" }}>
                    View receipt & tracking
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Shell>
  );
}
