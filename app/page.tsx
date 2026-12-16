import { publicPage } from "../lib/seo";
import { categories, discover } from "../lib/discovery.mjs";
import Link from "next/link";
import { Shell } from "./cart/order-view";
import { StorefrontFooter } from "./storefront-footer";

import { money } from "../lib/en";
export async function generateMetadata({searchParams}:{searchParams: Promise<Record<string,unknown>>}) {
  const params = await searchParams;
  const meta = publicPage("Shop the collection","/","Compare products and delivered prices from participating stores.");
  if(Object.keys(params).some(key=>!key.startsWith("utm_"))) meta.robots={index:false,follow:true};
  return meta;
}
const catalogArt:Record<string,number>={"field-notes":0,"tara-flask":1,"aangan-light":2,"safar-pack":3};
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; colour?: string; budget?: string; capacity?: string }>;
}) {
  const params = await searchParams;
  const value = (x:unknown) => typeof x === "string" ? x : "";
  const q = value(params.q), colour = value(params.colour), budget = value(params.budget);
  const capacity = value(params.capacity);
  const filters = {colour,budget,capacity};
  const labels = {colour:"Colour",budget:"Max ₹",capacity:"Capacity (ml)"};
  const [result, shops] = await Promise.all([
    discover(q, colour, budget, capacity).catch(() => ({state:"failure", products:[]})),
    categories().catch(() => [])
  ]);
  const {products, state} = result;
  return (
    <Shell home query={q} footer={<StorefrontFooter categories={shops} />}>
      <nav className="chips" aria-label="Shop categories">
        {shops.map((c) => (
          <Link key={c.id} href={"/categories/" + c.id}>
            {c.name}
          </Link>
        ))}
      </nav>
      {!q && !Object.values(filters).some(Boolean) && <section className="shophero">
        <div><p>Stationery collection</p><h2>Fieldwork Notebook</h2>
        <span>Clothbound cover. 192 dot-grid pages.</span><Link href="/products/field-notes">Shop notebook →</Link></div>
        <div className="hero-art" aria-hidden="true"/></section>}
      <div className="browse-title"><h1>{q ? "Search results" : "Shop the collection"}</h1></div>
      <div className="filterbar">
        <label>Variant colour<input form="catalog-search" name="colour" defaultValue={colour} placeholder="Any colour" /></label>
        <label>Max delivered price (₹)<input form="catalog-search" type="number" min="0" step="0.01" name="budget" defaultValue={budget} placeholder="Any price" /></label>
        <label>Capacity (ml)<input form="catalog-search" type="number" min="1" max="1000000" name="capacity" defaultValue={capacity} placeholder="Any capacity" /></label>
        <button form="catalog-search" className="stagebutton">Apply filters</button>
      </div>
      <nav className="chips" aria-label="Applied filters">
        {(Object.keys(filters) as (keyof typeof filters)[]).filter(key => filters[key]).map(key => {
          const kept = new URLSearchParams({q,...filters});
          kept.delete(key);
          return <Link key={key} href={"/?"+kept} aria-label={"Remove " + labels[key] + " " + filters[key]}>{labels[key]} {filters[key]} ×</Link>;
        })}
      </nav>
      {state === "invalidCapacity" && <p role="alert">Enter a whole capacity between 1 and 1,000,000 ml.</p>}
      {"expansion" in result && result.expansion && <p role="status">{result.expansion.note} · {result.expansion.term}</p>}
      <section className="shelf">
        {products.map((p) => (
          <article key={p.id}>
            {Object.hasOwn(catalogArt,p.id) && <Link aria-hidden="true" tabIndex={-1} href={"/products/"+p.id} className="product-art" style={{backgroundImage:"url(/catalog-"+catalogArt[p.id]+".webp)"}}/>}
            <p className="eyebrow">
              {p.category || p.format + " · " + p.pages + " pages"}
            </p>
            <h2>
              <Link href={"/products/" + p.id}>{p.name}</Link>
            </h2>
            <p>{p.description}</p>
            <b>
              {p.price
                ? "From " + money(Number(p.price)) + " delivered"
                : "Sold out"}
            </b>
          </article>
        ))}
      </section>
      {state === "empty" && <p role="status">No products match this search.</p>}
      {state === "ineligible" && <p role="status">Matching products have no in-stock offer within these filters.</p>}
      {state === "invalid" && <p role="alert">Enter a valid maximum price in rupees with up to two decimal places.</p>}
      {state === "failure" && <p role="alert">Catalog lookup failed. Please try your search again.</p>}
    </Shell>
  );
}
