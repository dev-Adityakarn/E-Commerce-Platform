import { transaction } from "./checkout.mjs";
import { pool } from "./db.mjs";
export class FinanceError extends Error {}
export async function balances(id) {
  const { rows } = await pool.query(
    `SELECT seller_id,sum(cash)::bigint cash,-sum(commission)::bigint commission,-sum(payable)::bigint payable,sum(recovery)::bigint recovery,-sum(disbursed)::bigint disbursed FROM fixture_journal WHERE sale_id=$1 GROUP BY seller_id ORDER BY seller_id`,
    [id],
  );
  return rows;
}
export async function buyerFinance(owner, id) {
  const { rows } = await pool.query(
    `SELECT l.id,l.title,l.colour,s.seller_name,l.units,EXISTS(SELECT FROM return_refund r WHERE r.line_id=l.id AND r.state='Pending') return_pending,
 (SELECT coalesce(sum(j.cash),0) FROM fixture_event e JOIN fixture_journal j USING(sale_id,event_key) WHERE e.line_id=l.id AND e.kind='exchange_collection') exchange_collected,
 (SELECT coalesce(-sum(j.cash),0) FROM fixture_event e JOIN fixture_journal j USING(sale_id,event_key) WHERE e.line_id=l.id AND e.kind='exchange_refund') exchange_refunded,
 (SELECT coalesce(sum(e.units),0)::int FROM fixture_event e WHERE e.line_id=l.id) refunded,
 l.price_paise::bigint+l.shipping_paise unit_total FROM basket b JOIN seller_order s ON s.purchase_id=b.id JOIN purchase_line l ON l.suborder_id=s.id WHERE b.owner_hash=$1 AND b.id=$2 ORDER BY s.seller_name,l.id`,
    [owner, id],
  );
  return rows;
}
async function lock(c, id) {
  const sale = await c.query(
    "SELECT id FROM fixture_sale WHERE purchase_id=$1 FOR UPDATE",
    [id],
  );
  if (!sale.rowCount) throw new FinanceError("Order unavailable");
}
async function event(c, id, key, kind, seller, line = null, units = null) {
  await c.query(
    `INSERT INTO fixture_event(sale_id,event_key,version,kind,seller_id,line_id,units)
 SELECT $1,$2,max(version)+1,$3,$4,$5,$6 FROM fixture_event WHERE sale_id=$1`,
    [id, key, kind, seller, line, units],
  );
}
export async function refundOne(owner, id, lineId, previous) {
  return transaction(async c=>{
    await lock(c,id);
    if((await c.query("SELECT FROM return_refund f JOIN purchase_line l ON l.id=f.line_id JOIN seller_order s ON s.id=l.suborder_id JOIN basket b ON b.id=s.purchase_id WHERE f.line_id=$1 AND f.state='Pending' AND b.id=$2 AND b.owner_hash=$3",[lineId,id,owner])).rowCount)
      throw new FinanceError("A return handler owns this refund");
    if((await c.query("SELECT FROM (SELECT line_id FROM replacement_event UNION ALL SELECT line_id FROM pickup_event) e JOIN purchase_line l ON l.id=e.line_id JOIN seller_order s ON s.id=l.suborder_id JOIN basket b ON b.id=s.purchase_id WHERE e.line_id=$1 AND b.id=$2 AND b.owner_hash=$3",[lineId,id,owner])).rowCount)throw new FinanceError("Use the unit-specific returns workflow for this line.");
    return refundOneInTransaction(c,owner,id,lineId,previous);
  });
}
export async function refundOneInTransaction(c, owner, id, lineId, previous) {
    await lock(c, id);
    const {
      rows: [line],
    } = await c.query(
      `SELECT l.id,(SELECT count(*)::int FROM unit_allocation WHERE line_id=l.id) units,a.item_paise price_paise,a.freight_paise shipping_paise,s.seller_id,i.rate_bp FROM purchase_line l JOIN unit_allocation a ON a.line_id=l.id AND a.ordinal=1 JOIN seller_order s ON s.id=l.suborder_id JOIN basket b ON b.id=s.purchase_id JOIN fixture_item i ON i.sale_id=b.id AND i.seller_id=s.seller_id WHERE b.id=$1 AND b.owner_hash=$2 AND l.id=$3`,
      [id, owner, lineId],
    );
    if (!line) throw new FinanceError("Order unavailable");
    const key = "refund:" + lineId + ":" + previous;
    if (
      (
        await c.query(
          "SELECT 1 FROM fixture_event WHERE sale_id=$1 AND event_key=$2",
          [id, key],
        )
      ).rowCount
    )
      return;
    const {
      rows: [count],
    } = await c.query(
      "SELECT coalesce(sum(units),0)::int qty FROM fixture_event WHERE line_id=$1",
      [lineId],
    );
    if (previous !== count.qty || previous >= line.units)
      throw new FinanceError("Refund quantity changed");
    const paid = (
      await c.query(
        "SELECT 1 FROM fixture_event WHERE sale_id=$1 AND seller_id=$2 AND kind IN ('payout','period_close')",
        [id, line.seller_id],
      )
    ).rowCount;
    const gross = line.price_paise + line.shipping_paise,
      fee = Math.floor((line.price_paise * line.rate_bp) / 10000),
      external = line.rate_bp ? gross - fee : 0;
    await event(c, id, key, "refund", line.seller_id, lineId, 1);
    await c.query(
      "INSERT INTO fixture_journal(sale_id,event_key,seller_id,cash,own_revenue,commission,payable,recovery) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
      [
        id,
        key,
        line.seller_id,
        -gross,
        line.rate_bp ? 0 : gross,
        fee,
        paid ? 0 : external,
        paid ? external : 0,
      ],
    );
}
// Local development command; there is no network payout endpoint.
export async function simulatePayout(id, seller) {
  return transaction(c => postSimulatedPayout(c,id,seller));
}
export async function postSimulatedPayout(c,id,seller) {
    await lock(c, id);
    if ((await c.query("SELECT 1 FROM seller_period WHERE seller_id=$1 AND state<>'Closed'",[seller])).rowCount) throw new FinanceError("Seller has an open settlement period");
    if((await c.query("SELECT FROM seller_order s JOIN current_receipt_hold h ON h.suborder_id=s.id WHERE s.purchase_id=$1 AND s.seller_id=$2 AND h.held",[id,seller])).rowCount)throw new FinanceError("Receipt is on hold");
    const key = "payout:" + seller;
    if (
      (
        await c.query(
          "SELECT 1 FROM fixture_event WHERE sale_id=$1 AND event_key=$2",
          [id, key],
        )
      ).rowCount
    )
      return;
    if ((await c.query("SELECT 1 FROM fixture_journal WHERE seller_id=$1 HAVING sum(recovery)>0",[seller])).rowCount)throw new FinanceError("Use a settlement period to reconcile seller recovery");
    const {
      rows: [r],
    } = await c.query(
      "SELECT -sum(payable)::bigint amount FROM fixture_journal WHERE sale_id=$1 AND seller_id=$2",
      [id, seller],
    );
    if (!r.amount || BigInt(r.amount) <= 0n)
      throw new FinanceError("No payable balance");
    await event(c, id, key, "payout", seller);
    await c.query(
      "INSERT INTO fixture_journal(sale_id,event_key,seller_id,cash,own_revenue,commission,payable,disbursed) VALUES($1,$2,$3,0,0,0,$4,-($4::bigint))",
      [id, key, seller, r.amount],
    );
}
