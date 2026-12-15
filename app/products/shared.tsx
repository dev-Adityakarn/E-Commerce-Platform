import Link from "next/link";
import { Shell } from "../cart/order-view";
import { add } from "../cart/actions";
import { money } from "../../lib/en";
export type Offer = {
  variant:string;
  id: string;
  seller: string;
  kind: string;
  colour: string;
  capacity_ml: number | null;
  price_paise: number;
  shipping_paise: number;
  units: number;
  eta_min: number;
  eta_max: number;
};
export default function Shared({
  p,
}: {
  p: {
    name: string;
    description: string;
    id: string;
    category: string;
    category_id: string;
    attrs: Record<string, string>;
    offers: Offer[];
  };
}) {
  return (
    <Shell>
      <Link href={"/categories/" + p.category_id}>← {p.category}</Link>

      {["tara-flask","aangan-light","safar-pack"].includes(p.id) && <div className="catalog-photo" role="img" aria-label={p.name} style={{backgroundImage:"url(/catalog-"+({"tara-flask":1,"aangan-light":2,"safar-pack":3} as Record<string,number>)[p.id]+".webp)"}}/>}
      <h1>{p.name}</h1>
      <p className="desc">{p.description}</p>
      <div className="marketgrid">
        <section>
          <h2>Product details</h2>
          <dl className="specs">
            {Object.entries(p.attrs).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h2>Compare offers</h2>
          {p.offers.map((o) => (
            <article className="parcel" key={o.id}>
              <p className="eyebrow">
                {o.kind === "first_party"
                  ? "Folio store"
                  : "Independent seller"}{" "}
                · {o.colour}{o.capacity_ml && " · " + o.capacity_ml + " ml"}
              </p>
              <h3>{o.seller}</h3>
              <b>{money(o.price_paise + o.shipping_paise)} delivered</b>
              <p>
                {o.units
                  ? o.units +
                    " in stock · " +
                    o.eta_min +
                    "–" +
                    o.eta_max +
                    " business days"
                  : "Sold out"}
              </p>
              <form action={add}>
                <input type="hidden" name="offer" value={o.id} />
                <button
                  className="buy"
                  disabled={!o.units}
                  aria-label={"Add to cart from " + o.seller}
                >
                  Add to cart
                </button>
              </form>
            </article>
          ))}
        </section>
      </div>
    </Shell>
  );
}
