import {publicPage,offerData,productJson} from "../../../lib/seo";
import Shared, {type Offer} from "../shared";
import { sharedDetail } from "../../../lib/discovery.mjs";
import { notFound, permanentRedirect } from "next/navigation";
import Link from "next/link";
import { Shell } from "../../cart/order-view";
import { pool } from "../../../lib/db.mjs";
import { money } from "../../../lib/en";
import { add } from "../../cart/actions";
export async function generateMetadata({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  const {rows:[p]}=await pool.query("SELECT name,description FROM product WHERE id=$1",[id]);
  return p ? publicPage(p.name,"/products/"+encodeURIComponent(id),p.description) : {};
}
export default async function Product({
  params, searchParams,
}: {
  searchParams: Promise<{variant?:string}>;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const {variant}=await searchParams;
  const alias=await pool.query("SELECT target FROM product_redirect WHERE source=$1",[id]);if(alias.rowCount) {
    const target=alias.rows[0].target;
    const mapped=variant && (await pool.query("SELECT b.id FROM variant a JOIN variant b ON b.product_id=$2 AND b.colour=a.colour AND b.capacity_ml IS NOT DISTINCT FROM a.capacity_ml WHERE a.product_id=$1 AND a.id=$3",[id,target,variant])).rows[0];
    permanentRedirect("/products/"+encodeURIComponent(target)+(mapped?"?variant="+encodeURIComponent(mapped.id):""));
  }
  const shared = await sharedDetail(id);
  if (shared) {
    const rows:Offer[]=shared.offers;
    const offers=variant ? rows.filter(o=>o.variant===variant) : rows;
    if (!offers.length) notFound();
    return <><script type="application/ld+json" dangerouslySetInnerHTML={{__html:productJson(shared.name,shared.description,"/products/"+encodeURIComponent(id),offers.map(o=>offerData(o.seller,o.price_paise+o.shipping_paise,o.units)))}}/><Shared p={{...shared,offers}} /></>;
  }
  const {
    rows: [p],
  } = await pool.query(
    `SELECT p.name,p.description,n.format,n.pages,v.colour,o.id,s.name seller,o.price_paise,o.shipping_paise,o.eta_min,o.eta_max,(SELECT sum(quantity) FROM stock WHERE offer_id=o.id) units FROM product p JOIN notebook_attributes n ON n.product_id=p.id JOIN variant v ON v.product_id=p.id JOIN purchasable_offer o ON o.variant_id=v.id JOIN seller s ON s.id=o.seller_id WHERE p.id=$1 ORDER BY o.id LIMIT 1`,
    [id],
  );
  if (!p) notFound();
  return (
    <Shell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{__html:productJson(p.name,p.description,"/products/"+encodeURIComponent(id),[offerData(p.seller,p.price_paise+p.shipping_paise,Number(p.units))])}}/>
      <Link href="/">← Notebook shelf</Link>
      <p className="eyebrow">Stationery / Notebooks</p>
      <h1>{p.name}</h1>
      <p>{p.description}</p>
      <div className="parcel">
        <h2>
          {p.format} · {p.pages} pages
        </h2>
        <p>
          {p.colour} cover · Sold by {p.seller}
        </p>
        <strong>{money(p.price_paise + p.shipping_paise)} delivered</strong>
        <p>
          {Number(p.units) > 0
            ? p.units +
              " available · " +
              p.eta_min +
              "–" +
              p.eta_max +
              " business days"
            : "Sold out"}
        </p>
        <form action={add}>
          <input type="hidden" name="offer" value={p.id} />
          <button className="buy" disabled={!Number(p.units)}>
            Add to cart
          </button>
        </form>
      </div>
    </Shell>
  );
}
