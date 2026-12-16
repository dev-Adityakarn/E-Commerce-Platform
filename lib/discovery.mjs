import { expandQuery } from "./query-language.mjs";
import { pool } from "./db.mjs";
export async function categories() {
  return (await pool.query("SELECT id,name FROM market_category ORDER BY name"))
    .rows;
}
export async function categoryProducts(id) {
  return (
    await pool.query(
      `WITH RECURSIVE branch AS(SELECT id FROM market_category WHERE id=$1 UNION ALL SELECT c.id FROM market_category c JOIN branch b ON c.parent=b.id)
 SELECT p.id,p.name,p.description,count(DISTINCT o.seller_id)::int sellers,min(o.price_paise::bigint+o.shipping_paise) FILTER(WHERE EXISTS(SELECT 1 FROM stock WHERE offer_id=o.id AND quantity>0)) price FROM product p JOIN market_definition d ON p.id=d.product_id JOIN branch ON branch.id=d.category_id JOIN variant v ON v.product_id=p.id JOIN purchasable_offer o ON o.variant_id=v.id GROUP BY p.id ORDER BY p.name`,
      [id],
    )
  ).rows;
}
export async function sharedDetail(id) {
  const {
    rows: [p],
  } = await pool.query(
    "SELECT p.*,c.name category,c.id category_id,d.attrs FROM product p JOIN market_definition d ON d.product_id=p.id JOIN market_category c ON c.id=d.category_id WHERE p.id=$1",
    [id],
  );
  if (!p) return null;
  const { rows } = await pool.query(
    `SELECT o.id,v.id variant,v.colour,v.capacity_ml,s.name seller,s.kind,o.price_paise,o.shipping_paise,o.eta_min,o.eta_max,(SELECT coalesce(sum(quantity),0)::int FROM stock WHERE offer_id=o.id) units FROM purchasable_offer o JOIN variant v ON v.id=o.variant_id JOIN seller s ON s.id=o.seller_id WHERE v.product_id=$1 ORDER BY v.colour,(SELECT coalesce(sum(quantity),0)>0 FROM stock WHERE offer_id=o.id) DESC,o.price_paise::bigint+o.shipping_paise,s.name`,
    [id],
  );
  return rows.length ? { ...p, offers: rows } : null;
}

export async function discover(query, colour, budget, capacity = "") {
  const q = query.trim();
  if (capacity && (!/^[1-9]\d{0,6}$/.test(capacity) || Number(capacity)>1000000)) return {state:"invalidCapacity", products:[]};
  if (budget && !/^\d{1,8}(\.\d{1,2})?$/.test(budget))
    return {state:"invalid", products:[]};
  const expansion = expandQuery(q);
  const cap = budget ? Math.round(Number(budget) * 100) : null;
  const {rows} = await pool.query(`
    WITH candidates AS (
      SELECT p.id,p.name,p.description,n.format,n.pages,c.name category,
        CASE WHEN lower(p.id)=lower($1) THEN 3 WHEN lower(i.model)=lower($1) THEN 2
          WHEN $1='' OR p.search_text @@ plainto_tsquery('simple',$1)
            OR strpos(lower(concat_ws(' ',p.name,p.description,c.name,n.format)),lower($1))>0 THEN 1 ELSE 0 END priority
      FROM product p LEFT JOIN product_identity i ON i.product_id=p.id
      LEFT JOIN notebook_attributes n ON n.product_id=p.id
      LEFT JOIN market_definition d ON d.product_id=p.id
      LEFT JOIN market_category c ON c.id=d.category_id
      WHERE NOT EXISTS(SELECT FROM product_redirect r WHERE r.source=p.id)
        AND EXISTS(SELECT FROM variant v JOIN purchasable_offer o ON o.variant_id=v.id WHERE v.product_id=p.id)
        AND (($5::text IS NOT NULL AND (p.search_text || to_tsvector('simple',concat_ws(' ',c.name,n.format))) @@ plainto_tsquery('simple',$5)) OR $1='' OR lower(p.id)=lower($1) OR lower(i.model)=lower($1)
          OR p.search_text @@ plainto_tsquery('simple',$1)
          OR strpos(lower(concat_ws(' ',p.name,p.description,c.name,n.format,CASE WHEN n.product_id IS NOT NULL THEN 'notebooks' END)),lower($1))>0)
    )
    SELECT c.*,eligible.price FROM candidates c LEFT JOIN LATERAL (
      SELECT min(o.price_paise::bigint+o.shipping_paise) price FROM variant v JOIN purchasable_offer o ON o.variant_id=v.id
      WHERE v.product_id=c.id AND ($2='' OR lower(v.colour)=lower($2))
        AND ($4::int IS NULL OR v.capacity_ml=$4)
        AND ($3::bigint IS NULL OR o.price_paise::bigint+o.shipping_paise <= $3)
        AND EXISTS(SELECT FROM stock st WHERE st.offer_id=o.id AND st.quantity>0)
    ) eligible ON true ORDER BY c.priority DESC,c.name,c.id`,[q,colour.trim(),cap,capacity || null,expansion?.term || null]);
  const products = rows.filter(row => row.price !== null);
  return {expansion:rows.some(r=>r.priority===0) ? expansion : null, state: products.length ? "results" : rows.length ? "ineligible" : "empty", products};
}
