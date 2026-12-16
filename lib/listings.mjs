import { pool } from "./db.mjs";
import { transaction } from "./checkout.mjs";
import { account } from "./work.mjs";
export class ListingError extends Error {}
export async function desk(token) {
  const {
    rows: [actor],
  } = await pool.query(
    "SELECT id,role,seller_id FROM staff_account WHERE id=$1 AND enabled AND role IN ('employee','moderator')",
    [account(token)],
  );
  if (!actor) return null;
  const { rows } = await pool.query(
    "SELECT * FROM listing_draft WHERE author=$1 OR ($2='moderator' AND stage<>'Draft') ORDER BY name,id",
    [actor.id, actor.role],
  );
  return { actor, rows };
}
export async function draft(token, x) {
  return transaction(async (c) => {
    const {
      rows: [actor],
    } = await c.query(
      "SELECT id,seller_id FROM staff_account WHERE id=$1 AND enabled AND role='employee' FOR SHARE",
      [account(token)],
    );
    if (!actor) throw new ListingError("Employee access required.");
    try {
      await c.query(
        "INSERT INTO listing_draft(author,seller_id,name,description,category,format,pages,colour,price_paise,quantity) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        [
          actor.id,
          actor.seller_id,
          x.name,
          x.description,
          x.category,
          x.format,
          x.pages,
          x.colour,
          x.price,
          x.quantity,
        ],
      );
    } catch (e) {
      if (["23514", "22P02", "22003", "23502"].includes(e.code))
        throw new ListingError(
          "Check the notebook attributes, item price and stock.",
        );
      throw e;
    }
  });
}
export async function transition(token, id, target) {
  return transaction(async (c) => {
    const {
      rows: [d],
    } = await c.query(
      `SELECT d.*,a.id actor,a.role FROM listing_draft d JOIN staff_account a ON a.enabled AND a.id=$2 WHERE d.id=$1 FOR UPDATE OF d FOR SHARE OF a`,
      [id, account(token)],
    );
    if (!d) throw new ListingError("Listing unavailable.");
    if (
      target === "Submitted"
        ? d.role !== "employee" || d.author !== d.actor
        : d.role !== "moderator"
    )
      throw new ListingError("This action requires a different role.");
    if (d.stage === target) return;
    const prior = {
      Submitted: "Draft",
      Approved: "Submitted",
      Published: "Approved",
    };
    if (!Object.hasOwn(prior, target) || d.stage !== prior[target])
      throw new ListingError("Review the current listing state.");
    if (target === "Published") {
      await c.query("INSERT INTO product VALUES($1,$2,$3)", [
        id,
        d.name,
        d.description,
      ]);
      await c.query("INSERT INTO notebook_attributes VALUES($1,$2,$3)", [
        id,
        d.format,
        d.pages,
      ]);
      await c.query("INSERT INTO variant VALUES($1,$1,$2)", [id, d.colour]);
      await c.query("INSERT INTO offer VALUES($1,$1,$2,$1,'new',$3,0,2,3)", [
        id,
        d.seller_id,
        d.price_paise,
      ]);
      const stock = await c.query(
        "INSERT INTO stock SELECT $1,id,seller_id,$3 FROM warehouse WHERE seller_id=$2 ORDER BY id LIMIT 1",
        [id, d.seller_id, d.quantity],
      );
      if (!stock.rowCount) throw new ListingError("A warehouse is required.");
    }
    await c.query(
      "UPDATE listing_draft SET stage=$2,reviewed_by=CASE WHEN $2='Approved' THEN $3 ELSE reviewed_by END WHERE id=$1",
      [id, target, d.actor],
    );
  });
}
export async function search(q) {
  return (
    await pool.query(
      `SELECT p.id,p.name,p.description,n.format,n.pages,min(o.price_paise::bigint+o.shipping_paise) FILTER(WHERE EXISTS(SELECT 1 FROM stock WHERE offer_id=o.id AND quantity>0)) price
 FROM product p JOIN notebook_attributes n ON n.product_id=p.id JOIN variant v ON v.product_id=p.id JOIN purchasable_offer o ON o.variant_id=v.id
 WHERE strpos(lower(p.name||' '||p.description||' '||n.format||' notebooks'),lower($1))>0 GROUP BY p.id,n.format,n.pages ORDER BY p.name`,
      [q],
    )
  ).rows;
}
