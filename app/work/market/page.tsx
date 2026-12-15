import { AttributeFields } from "../templates/fields";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import { desk, latestTemplate } from "../../../lib/market.mjs";
import { pool } from "../../../lib/db.mjs";
import { money } from "../../../lib/en";
import { Shell } from "../../cart/order-view";
import { act } from "./actions";
import ImportForm from "./import";
function Hidden({ name, value }: { name: string; value: string | number }) {
  return <input type="hidden" name={name} value={value} />;
}
function Terms({ price, units }: { price?: number; units?: number }) {
  return (
    <>
      <label>
        Item price (paise)
        <input
          name="price"
          type="number"
          required
          min="1"
          max="10000000"
          defaultValue={price}
        />
      </label>
      <label>
        Available units
        <input
          name="units"
          type="number"
          required
          min="0"
          max="9999"
          defaultValue={units}
        />
      </label>
    </>
  );
}
export default async function Market({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; error?: string }>;
}) {
  const d = await desk((await cookies()).get("folio_staff")?.value);
  if (!d) notFound();
  const params = await searchParams;
  const selected = d.categories.find((c) => c.id === params.category);
  const admin = d.a.role === "admin",
    seller = ["seller", "operator"].includes(d.a.role);
  return (
    <Shell>
      <Link href="/work">← Staff workspace</Link>
      <p className="eyebrow">{d.a.id}</p>
      <h1>
        {admin ? "Category studio" : seller ? "Seller offers" : "Offer review"}
      </h1>
      {seller && (
        <p className="store-context">
          Current store · <strong>{d.a.store_name}</strong> ·{" "}
          {d.a.store_kind === "first_party"
            ? "First-party"
            : "Independent seller"}
        </p>
      )}
      {seller && <Link href="/work/offers">Edit published offers</Link>}
      {!seller && (
        <nav className="chips">
          <Link href="/work/templates">Catalog templates</Link>
          <Link href="/work/duplicates">Duplicate review</Link>
        </nav>
      )}
      {params.error && (
        <p className="notice" role="alert">
          {params.error}
        </p>
      )}
      {admin && (
        <>
          <form action={act} className="parcel draft">
            <h2>Create category</h2>
            <Hidden name="action" value="Category" />
            <label>
              Category name
              <input name="name" required />
            </label>
            <label>
              Parent category
              <select name="parent" aria-label="Parent category">
                <option value="">None</option>
                {d.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Required attributes
              <input name="keys" placeholder="Material, Capacity" />
            </label>
            <button className="buy">Create category</button>
          </form>
          <h2>Shared products</h2>
          <p>Select a category to define a product and its first variant.</p>
          <nav className="chips">
            {d.categories.map((c) => (
              <Link key={c.id} href={"?category=" + c.id}>
                {c.name}
              </Link>
            ))}
          </nav>
          {selected && (
            <form className="parcel draft" action={act}>
              <h2>{selected.name}</h2>
              <Hidden name="action" value="Product" />
              <Hidden name="category" value={selected.id} />
              <label>
                Product name
                <input name="name" required />
              </label>
              <label>
                Description
                <textarea name="description" required />
              </label>
              <label>
                Variant name
                <input name="variant" required />
              </label>
              <AttributeFields
                schema={(await latestTemplate(pool, selected.id)).schema}
              />
              <button className="buy">Create shared product</button>
            </form>
          )}
        </>
      )}
      {seller && (
        <>
          {d.variants.length ? (
            <form className="parcel draft" action={act}>
              <h2>Draft an offer</h2>
              <Hidden name="action" value="Save" />
              <label>
                Shared variant
                <select name="variant" aria-label="Shared variant">
                  {d.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} · {v.colour}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Merchant SKU
                <input name="sku" required />
              </label>
              <Terms />
              <button className="buy">Save draft</button>
            </form>
          ) : (
            <p>No shared variants available yet.</p>
          )}
          <details className="parcel">
            <summary>Variant IDs for import</summary>
            {d.variants.map((v) => (
              <p key={v.id}>
                {v.name} · {v.colour}
                <br />
                <code>{v.id}</code>
              </p>
            ))}
          </details>
          <ImportForm />
        </>
      )}
      {seller && <h2>Store offers ({d.drafts.length})</h2>}
      {!admin && !d.drafts.length && <p>No offers awaiting action.</p>}
      {d.drafts.map((r) => (
        <section className="parcel" key={r.id}>
          <p className="eyebrow">
            {r.stage} · {r.sku}
          </p>
          <h2>{r.name}</h2>
          <p>
            {r.seller} · {r.colour} · {money(r.price)} · {r.units} units
          </p>
          {r.reason && <p className="notice">Return reason · {r.reason}</p>}
          {seller && ["Draft", "Returned"].includes(r.stage) && (
            <details>
              <summary>Edit terms</summary>
              <form className="draft" action={act}>
                {Object.entries({
                  action: "Save",
                  id: r.id,
                  revision: r.revision,
                  sku: r.sku,
                  variant: r.variant_id,
                }).map(([k, v]) => (
                  <Hidden key={k} name={k} value={v} />
                ))}
                <Terms price={r.price} units={r.units} />
                <button className="stagebutton">Save changes</button>
              </form>
            </details>
          )}
          {((seller && r.stage === "Draft") ||
            (!seller && r.stage === "Submitted")) && (
            <form className="draft" action={act}>
              <Hidden name="id" value={r.id} />
              <Hidden name="revision" value={r.revision} />
              {seller ? (
                <button className="stagebutton" name="action" value="Submit">
                  Submit for review
                </button>
              ) : (
                <>
                  <button className="stagebutton" name="action" value="Approve">
                    Approve and publish
                  </button>
                  <label>
                    Return reason
                    <input name="reason" maxLength={280} />
                  </label>
                  <button className="secondary" name="action" value="Return">
                    Send back
                  </button>
                </>
              )}
            </form>
          )}
        </section>
      ))}
    </Shell>
  );
}
