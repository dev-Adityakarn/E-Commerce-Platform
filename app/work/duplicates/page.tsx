import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import { duplicateDesk } from "../../../lib/market.mjs";
import { Shell } from "../../cart/order-view";
import { review } from "./actions";
export default async function Duplicates({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const d = await duplicateDesk((await cookies()).get("folio_staff")?.value);
  if (!d) notFound();
  const admin = d.a.role === "admin";
  const options = d.products.map((p) => (
    <option key={p.id} value={p.id}>
      {p.name} · {p.id.slice(0, 8)}
    </option>
  ));
  return (
    <Shell>
      <Link href="/work/market">← Marketplace catalog</Link>
      <p className="eyebrow">{d.a.role}</p>
      <h1>Duplicate review</h1>
      {(await searchParams).error && (
        <p role="alert">{(await searchParams).error}</p>
      )}
      {admin && (
        <>
          <details className="parcel">
            <summary>Record manufacturer identity</summary>
            <form action={review} className="draft">
              <input type="hidden" name="task" value="identity" />
              <label>
                Product
                <select name="id" aria-label="Product">
                  {d.products
                    .filter((p) => !p.maker)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Maker
                <input name="maker" required />
              </label>
              <label>
                Model identifier
                <input name="model" required />
              </label>
              <label>
                Units per pack
                <input type="number" name="pack" min="1" required />
              </label>
              <button className="stagebutton">Record identity</button>
            </form>
          </details>
          <form action={review} className="parcel draft">
            <h2>Propose a canonical product</h2>
            <input type="hidden" name="task" value="propose" />
            <label>
              Original product
              <select name="source" aria-label="Original product">
                {options}
              </select>
            </label>
            <label>
              Canonical product
              <select name="target" aria-label="Canonical product">
                {options}
              </select>
            </label>
            <label>
              Reason
              <textarea name="reason" required minLength={8} />
            </label>
            <button className="stagebutton">Submit for duplicate review</button>
          </form>
        </>
      )}
      {!d.reviews.length && <p>No duplicate proposals.</p>}
      {d.reviews.map((r) => (
        <section key={r.id} className="parcel">
          <p className="eyebrow">{r.state}</p>
          <h2>
            {r.original} → {r.canonical}
          </h2>
          <p>{r.reason}</p>
          <p>
            {r.maker} · {r.model} · {r.pack_units} per pack
          </p>
          {!admin && r.state === "Pending" && (
            <form action={review}>
              <input type="hidden" name="id" value={r.id} />
              <button name="task" value="approve" className="stagebutton">
                Approve redirect
              </button>{" "}
              <button name="task" value="decline" className="secondary">
                Decline
              </button>
            </form>
          )}
        </section>
      ))}
    </Shell>
  );
}
