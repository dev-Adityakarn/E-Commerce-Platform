import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import { templateDesk } from "../../../lib/market.mjs";
import { Shell } from "../../cart/order-view";
import { AttributeFields, Rule } from "./fields";
import { update } from "./actions";
export default async function Templates({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const d = await templateDesk((await cookies()).get("folio_staff")?.value);
  if (!d) notFound();
  return (
    <Shell>
      <Link href="/work/market">← Marketplace catalog</Link>
      <p className="eyebrow">{d.a.role}</p>
      <h1>Catalog templates</h1>
      {(await searchParams).error && (
        <p role="alert">{(await searchParams).error}</p>
      )}
      {d.a.role === "admin" ? (
        <>
          <p>
            New products use the latest version. Published products keep their
            reviewed version until a moderator updates them.
          </p>
          {d.categories.map((c) => (
            <section className="parcel" key={c.id}>
              <h2>{c.name}</h2>
              <p>Version {c.version}</p>
              <ul>
                {Object.entries(c.schema as Record<string, Rule>).map(
                  ([key, v]) => (
                    <li key={key}>
                      {key} · {v.type}
                      {v.choices ? " · " + v.choices.join(", ") : ""}
                    </li>
                  ),
                )}
              </ul>
              <details>
                <summary>Revise template</summary>
                <form action={update} className="draft">
                  <input type="hidden" name="task" value="evolve" />
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="version" value={c.version} />
                  <label>
                    Attribute name
                    <input name="key" required />
                  </label>
                  <label>
                    Type
                    <select name="type" aria-label="Type">
                      <option value="text">Text</option>
                      <option value="integer">Whole number</option>
                      <option value="choice">Choice</option>
                    </select>
                  </label>
                  <label>
                    Choices (comma-separated)
                    <input name="choices" />
                  </label>
                  <button className="stagebutton">Create next version</button>
                </form>
              </details>
            </section>
          ))}
        </>
      ) : (
        <>
          <p>Review products against the current category requirements.</p>
          {!d.pending.length && <p>No product corrections pending.</p>}
          {d.pending.map((p) => (
            <section className="parcel" key={p.id}>
              <h2>{p.name}</h2>
              <p>
                Version {p.version} → {p.target}
              </p>
              <details>
                <summary>Previously reviewed values</summary>
                <dl className="specs">
                  {Object.entries(
                    p.attrs as Record<string, string | number>,
                  ).map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </details>
              <form action={update} className="draft">
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="version" value={p.version} />
                <input type="hidden" name="target" value={p.target} />
                <AttributeFields schema={p.schema} values={p.attrs} />
                <button className="stagebutton">
                  Approve corrected attributes
                </button>
              </form>
            </section>
          ))}
        </>
      )}
    </Shell>
  );
}
