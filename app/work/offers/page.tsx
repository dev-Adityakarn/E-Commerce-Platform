import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import { desk, liveOffers } from "../../../lib/market.mjs";
import { Shell } from "../../cart/order-view";
import { save } from "./save";
export default async function Live({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string; sku?: string }>;
}) {
  const token = (await cookies()).get("folio_staff")?.value;
  const d = await desk(token);
  if (!d || !["seller", "operator"].includes(d.a.role)) notFound();
  const params = await searchParams;
  const offers = await liveOffers(token, params.sku || "");
  return (
    <Shell>
      <Link href="/work/market">← Seller catalog</Link>
      <p className="eyebrow">{d.a.store_name}</p>
      <h1>Published offers</h1>
      <p>Changes take effect on the storefront as soon as you save.</p>
      {params.error && (
        <p className="notice" role="alert">
          {params.error}
        </p>
      )}
      {params.saved && (
        <p className="store-context" role="status">
          Offer updated.
        </p>
      )}
      <form className="draft"><label>Find by exact merchant SKU<input name="sku" defaultValue={params.sku} /></label><button className="stagebutton">Find offer</button></form>
      {offers.map((o) => (
        <section className="parcel" key={o.id + o.warehouse}>
          <p className="eyebrow">
            {o.colour} · Warehouse {o.warehouse}
          </p>
          <h2>{o.name}</h2>
          <form className="draft" action={save}>
            <input type="hidden" name="id" value={o.id} />
            <input type="hidden" name="warehouse" value={o.warehouse} />
            <input type="hidden" name="version" value={o.version} />
            <label>
              Merchant SKU
              <input name="sku" defaultValue={o.sku} required maxLength={64} />
            </label>
            <label>
              Item price (paise)
              <input
                name="price"
                type="number"
                min="1"
                max="10000000"
                defaultValue={o.price}
                required
              />
            </label>
            <label>
              Available units in this warehouse
              <input
                name="units"
                type="number"
                min="0"
                max="9999"
                defaultValue={o.units}
                required
              />
            </label>
            <button className="stagebutton">Save offer</button>
          </form>
        </section>
      ))}
      {!offers.length && <p>No published offers for this store.</p>}
    </Shell>
  );
}
