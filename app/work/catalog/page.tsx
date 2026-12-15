import Link from "next/link";
import { logout } from "../actions";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Shell } from "../../cart/order-view";
import { desk } from "../../../lib/listings.mjs";
import { save } from "./actions";
import { money } from "../../../lib/en";
export default async function Catalog({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const d = await desk((await cookies()).get("folio_staff")?.value);
  if (!d) notFound();
  const editor = d.actor.role === "employee";
  return (
    <Shell>
      <div className="sum">
        <p className="eyebrow">{d.actor.id} · Stationery</p>
        <form action={logout}>
          <button className="textbutton">Sign out</button>
        </form>
      </div>
      <h1>{editor ? "Listing desk" : "Catalog review"}</h1>
      {!editor && <Link href="/work/market">Review seller offers</Link>}
      {(await searchParams).error && (
        <p role="alert">{(await searchParams).error}</p>
      )}
      {editor && (
        <form className="parcel draft" action={save}>
          <h2>Draft a notebook</h2>
          <label>
            Product name
            <input name="name" required maxLength={100} />
          </label>
          <label>
            Description
            <textarea
              name="description"
              required
              minLength={8}
              maxLength={500}
            />
          </label>
          <label>
            Category
            <select name="category" aria-label="Category">
              <option>Notebooks</option>
            </select>
          </label>
          <label>
            Format
            <select name="format" aria-label="Format">
              <option>A5</option>
              <option>A6</option>
            </select>
          </label>
          <label>
            Pages
            <input
              type="number"
              name="pages"
              min="16"
              max="640"
              step="2"
              required
            />
          </label>
          <label>
            Cover colour
            <input name="colour" required minLength={2} />
          </label>
          <label>
            Item price (INR paise)
            <input name="price" type="number" min="1" max="10000000" required />
          </label>
          <label>
            Warehouse units
            <input name="quantity" type="number" min="1" max="9999" required />
          </label>
          <button className="buy">Save draft</button>
        </form>
      )}
      {d.rows.map((r) => {
        const target = editor
          ? r.stage === "Draft"
            ? "Submitted"
            : ""
          : r.stage === "Submitted"
            ? "Approved"
            : r.stage === "Approved"
              ? "Published"
              : "";
        return (
          <section className="parcel" key={r.id}>
            <p className="eyebrow">{r.stage}</p>
            <h2>{r.name}</h2>
            <p>{r.description}</p>
            <p>
              {r.category} · {r.format} · {r.pages} pages · {r.colour}
            </p>
            <p>
              {money(r.price_paise)} · {r.quantity} units
            </p>
            {target && (
              <form action={save}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="target" value={target} />
                <button className="stagebutton">
                  {
                    {
                      Submitted: "Submit for review",
                      Approved: "Approve",
                      Published: "Publish",
                    }[target]
                  }
                </button>
              </form>
            )}
          </section>
        );
      })}
    </Shell>
  );
}
