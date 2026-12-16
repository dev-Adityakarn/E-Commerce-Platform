import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { queue, nextStage } from "../../lib/work.mjs";
import { Shell } from "../cart/order-view";
import { move, logout } from "./actions";
export default async function Work({
  searchParams,
}: {
  searchParams: Promise<{ stale?: string }>;
}) {
  const data = await queue((await cookies()).get("folio_staff")?.value);
  if (!data) redirect("/work/sign-in");
  if (data.actor.role==="return_support") redirect("/work/returns");
  if (["finance_operator","finance_approver"].includes(data.actor.role)) redirect("/work/finance");
  if (["employee", "moderator"].includes(data.actor.role))
    redirect("/work/catalog");
  return (
    <Shell>
      <div className="sum">
        <p className="eyebrow">
          {data.actor.role} · {data.actor.id}
        </p>
        <form action={logout}>
          <button className="textbutton">Sign out</button>
        </form>
      </div>
      <h1>Fulfillment queue</h1>{["seller","operator"].includes(data.actor.role)&&<p><Link href="/work/support">Seller support</Link></p>}
      {data.actor.role==="admin" && <p><Link href="/work/operations">Seller trading status</Link></p>}
      {["operator","seller"].includes(data.actor.role) && <p><Link href="/work/returns">Warehouse returns</Link></p>}
      {["operator","seller"].includes(data.actor.role) && <p><Link href="/work/parcels">Packages and support</Link></p>}
      {data.actor.role==="seller" && <p><Link href="/work/finance">Seller statement</Link></p>}
      {["admin", "seller", "operator"].includes(data.actor.role) && (
        <Link href="/work/market">Manage marketplace catalog</Link>
      )}
      <p>Local shipment simulation</p>
      {(await searchParams).stale && (
        <p role="alert">
          This action is unavailable. Review the current status.
        </p>
      )}
      {!data.rows.length && <p>No delivery groups assigned.</p>}
      {data.rows.map((r) => (
        <section className="parcel workgroup" key={r.id}>
          <p className="eyebrow">Delivery group · {r.id.slice(0, 8)}</p>
          <h2>{r.seller_name}</h2>
          <p>Sample invoice DEMO-{r.invoice_no}</p>
          {r.items.map(
            (
              i: { title: string; colour: string; units: number },
              n: number,
            ) => (
              <p key={n}>
                {i.title} · {i.colour} × {i.units}
              </p>
            ),
          )}
          <div className="sum">
            <b>{r.stage}</b>
            {r.split&&<span>Updated by individual package scans</span>}
            {!r.split && r.stage in nextStage && (
              <form action={move}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="stage" value={r.stage} />
                <button className="stagebutton">
                  Mark{" "}
                  {nextStage[r.stage as keyof typeof nextStage].toLowerCase()}
                </button>
              </form>
            )}
          </div>
        </section>
      ))}
    </Shell>
  );
}
