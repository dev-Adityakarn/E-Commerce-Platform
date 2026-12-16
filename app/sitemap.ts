import type {MetadataRoute} from "next";
import {pool} from "../lib/db.mjs";
import {siteUrl} from "../lib/seo";
export const dynamic="force-dynamic";
export default async function sitemap():Promise<MetadataRoute.Sitemap> {
  const {rows}=await pool.query(`SELECT '/products/' AS prefix,p.id FROM product p WHERE
    EXISTS(SELECT FROM variant v JOIN purchasable_offer o ON o.variant_id=v.id WHERE v.product_id=p.id)
    AND NOT EXISTS(SELECT FROM product_redirect r WHERE r.source=p.id)
    UNION ALL SELECT '/categories/',id::text FROM market_category ORDER BY 1,2`);
  return [{url:siteUrl("/")},...rows.map(r=>({url:siteUrl(r.prefix+encodeURIComponent(r.id))}))];
}
