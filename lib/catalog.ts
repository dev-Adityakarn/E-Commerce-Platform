import { pool } from "./db.mjs";
export type Listing = {
  id: string;
  variant: string;
  colour: string;
  seller: string;
  kind: "first_party" | "third_party";
  condition: "new" | "like_new";
  price: number;
  shipping: number;
  stock: number;
  low: number;
  high: number;
};
export async function getNotebook() {
  const result = await pool.query(
    `SELECT p.name,p.description,
 jsonb_agg(jsonb_build_object('id',o.id,'variant',v.id,'colour',v.colour,'seller',s.name,'kind',s.kind,
 'condition',o.condition,'price',o.price_paise,'shipping',o.shipping_paise,'stock',COALESCE(q.units,0),'low',o.eta_min,'high',o.eta_max)
 ORDER BY (v.id='moss') DESC,(s.kind='first_party') DESC,COALESCE(q.units,0)>0 DESC,o.id) listings
 FROM product p JOIN variant v ON v.product_id=p.id JOIN purchasable_offer o ON o.variant_id=v.id JOIN seller s ON s.id=o.seller_id
 LEFT JOIN (SELECT offer_id,sum(quantity) units FROM stock GROUP BY offer_id) q ON q.offer_id=o.id
 WHERE p.id=$1 GROUP BY p.id`,
    ["field-notes"],
  );
  return result.rows[0] as
    { name: string; description: string; listings: Listing[] } | undefined;
}
