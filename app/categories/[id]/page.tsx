import {publicPage} from "../../../lib/seo";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Shell } from "../../cart/order-view";
import { categories, categoryProducts } from "../../../lib/discovery.mjs";
import { money } from "../../../lib/en";
export async function generateMetadata({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  const c=(await categories()).find(c=>c.id===id);
  if(!c) notFound();
  return publicPage(c.name,"/categories/"+encodeURIComponent(id),"Shop "+c.name+" and compare delivered prices.");
}
export default async function Category({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const c = (await categories()).find((c) => c.id === id);
  if (!c) notFound();
  const rows = await categoryProducts(id);
  return (
    <Shell>
      <Link href="/">← Storefront</Link>
      <p className="eyebrow">Shop by category</p>
      <h1>{c.name}</h1>
      {rows.length ? (
        <section className="shelf marketcards">
          {rows.map((r) => (
            <article key={r.id}>
              <p className="eyebrow">
                {r.sellers} {r.sellers === 1 ? "seller" : "sellers"}
              </p>
              <h2>
                <Link href={"/products/" + r.id}>{r.name}</Link>
              </h2>
              <p>{r.description}</p>
              <b>
                {r.price
                  ? "From " + money(Number(r.price)) + " delivered"
                  : "Sold out"}
              </b>
            </article>
          ))}
        </section>
      ) : (
        <p>No published offers in this category yet.</p>
      )}
    </Shell>
  );
}
