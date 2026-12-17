import {allocateDiscount,settlementLines} from "./quote-discount.mjs";
import { createHash } from "node:crypto";
import { pool, requireDemo } from "./db.mjs";

export class CheckoutError extends Error {}
export async function transaction(work) {
  requireDemo();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
export async function addItem(owner, offer, accountId = null, quantity = 1) {
  const addQty = Math.max(1, Math.min(99, Math.floor(Number(quantity) || 1)));
  return transaction(async (c) => {
    const {
      rows: [cart],
    } = await c.query(
      "INSERT INTO basket(owner_hash, account_id) VALUES($1, $2) ON CONFLICT(owner_hash) WHERE NOT closed DO UPDATE SET account_id=COALESCE(basket.account_id, excluded.account_id) RETURNING id",
      [owner, accountId],
    );
    await checkTrading(c,[offer]);
    const {
      rows: [stock],
    } = await c.query(
      `SELECT COALESCE(sum(st.quantity),0)::integer AS available,
              MAX(COALESCE(p.moq, 1))::integer AS moq,
              MAX(p.id) AS product_id
       FROM stock st
       JOIN offer o ON o.id = st.offer_id
       JOIN variant v ON v.id = o.variant_id
       JOIN product p ON p.id = v.product_id
       WHERE st.offer_id = $1`,
      [offer],
    );
    if (!stock?.available) throw new CheckoutError("Sold out");
    const minOrder = Math.max(1, Number(stock.moq || 1));
    const existingLine = await c.query(
      "SELECT units FROM basket_line WHERE basket_id = $1 AND offer_id = $2 FOR UPDATE",
      [cart.id, offer],
    );
    const currentUnits = existingLine.rows[0]?.units || 0;
    const effectiveAdd = currentUnits === 0 && addQty < minOrder ? minOrder : addQty;
    const nextUnits = currentUnits + effectiveAdd;
    if (nextUnits > Math.min(stock.available, 99)) {
      throw new CheckoutError("Quantity exceeds available stock");
    }
    await c.query(
      "INSERT INTO basket_line VALUES($1,$2,$3) ON CONFLICT(basket_id,offer_id) DO UPDATE SET units=$3",
      [cart.id, offer, nextUnits],
    );
    return { productId: stock.product_id, units: nextUnits };
  });
}
export async function removeItem(owner, offer) {
  return transaction(async (c) => {
    const {
      rows: [cart],
    } = await c.query(
      "SELECT id FROM basket WHERE owner_hash=$1 AND NOT closed FOR UPDATE",
      [owner],
    );
    if (cart)
      await c.query(
        "DELETE FROM basket_line WHERE basket_id=$1 AND offer_id=$2",
        [cart.id, offer],
      );
  });
}
const lineQuery = `SELECT o.id,o.seller_id,o.variant_id,o.condition,s.trading_paused,s.name AS seller,p.name AS title,concat_ws(' · ',v.colour,CASE WHEN v.capacity_ml IS NOT NULL THEN v.capacity_ml||' ml' END) AS colour,l.units,o.price_paise,o.shipping_paise,o.eta_min,o.eta_max,
 (SELECT coalesce(sum(quantity),0)::integer FROM stock WHERE offer_id=o.id) available
 FROM basket_line l JOIN offer o ON l.offer_id=o.id JOIN variant v ON v.id=o.variant_id JOIN product p ON p.id=v.product_id JOIN seller s ON s.id=o.seller_id WHERE l.basket_id=$1 ORDER BY o.id`;
const quote = (rows) =>
  createHash("sha256")
    .update(
      JSON.stringify(
        rows.map((r) => [r.id, r.units, r.price_paise, r.shipping_paise,r.eta_min,r.eta_max]),
      ),
    )
    .digest("hex");
export async function review(owner) {
  const {
    rows: [cart],
  } = await pool.query(
    "SELECT id FROM basket WHERE owner_hash=$1 AND NOT closed",
    [owner],
  );
  if (!cart) return null;
  const { rows } = await pool.query(lineQuery, [cart.id]);
  return { id: cart.id, lines: rows, quote: quote(rows) };
}
export async function checkout(owner, id, expected, decline = false) {
  return transaction(c => capture(c,owner,id,expected,decline));
}
async function capture(c,owner,id,expected,decline) {
    const {
      rows: [cart],
    } = await c.query(
      "SELECT closed FROM basket WHERE id=$1 AND owner_hash=$2 FOR UPDATE",
      [id, owner],
    );
    if (!cart) throw new CheckoutError("Cart unavailable");
    if (cart.closed) return id;
    const { rows } = await c.query(lineQuery + " FOR UPDATE OF o", [id]);
    if (!rows.length || quote(rows) !== expected)
      throw new CheckoutError(
        "Your cart or price changed. Review the updated total.",
      );
    return recordPurchase(c,id,rows,decline);
}
async function checkTrading(c,offers) {
 const {rows}=await c.query("SELECT DISTINCT seller_id FROM offer WHERE id=ANY($1::text[]) ORDER BY seller_id",[offers]);
 for(const {seller_id} of rows){
  const {rows:[seller]}=await c.query("SELECT name,trading_paused FROM seller WHERE id=$1 FOR SHARE",[seller_id]);
  if(seller.trading_paused)throw new CheckoutError(seller.name+" has paused sales. Remove this seller’s item or try again later.");
 }
}
async function recordPurchase(c,id,rows,decline=false) {
    await checkTrading(c,rows.map(r=>r.id));
    await c.query(
      "INSERT INTO purchase(id, account_id) VALUES($1, (SELECT account_id FROM basket WHERE id = $1))",
      [id],
    );
    for (const line of rows) {
      const {
        rows: [sub],
      } = await c.query(
        "INSERT INTO seller_order(purchase_id,seller_id,seller_name) VALUES($1,$2,$3) ON CONFLICT(purchase_id,seller_id) DO UPDATE SET seller_name=excluded.seller_name RETURNING id",
        [id, line.seller_id, line.seller],
      );
      const {
        rows: [item],
      } = await c.query(
        "INSERT INTO purchase_line(suborder_id,offer_id,title,colour,units,price_paise,shipping_paise,unit_discount_paise) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id",
        [
          sub.id,
          line.id,
          line.title,
          line.colour,
          line.units,
          line.price_paise,
          line.shipping_paise,
          line.unit_discount_paise??0,
        ],
      );
      let remaining = line.units;
      const locations = await c.query(
        "SELECT warehouse_id,quantity FROM stock WHERE offer_id=$1 ORDER BY warehouse_id FOR UPDATE",
        [line.id],
      );
      for (const location of locations.rows) {
        const qty = Math.min(remaining, location.quantity);
        if (!qty) continue;
        await c.query(
          "UPDATE stock SET quantity=quantity-$3 WHERE offer_id=$1 AND warehouse_id=$2",
          [line.id, location.warehouse_id, qty],
        );
        await c.query("INSERT INTO reservation VALUES($1,$2,$3)", [
          item.id,
          location.warehouse_id,
          qty,
        ]);
        remaining -= qty;
      }
      if (remaining)
        throw new CheckoutError(
          "Stock changed. Remove unavailable items to continue.",
        );
    }
    if (decline)
      throw new CheckoutError("Demo payment declined. Your cart is saved.");
    await c.query("SELECT issue_demo_invoices($1)", [id]);
    await c.query("SELECT post_order_payment($1)", [id]);
    await c.query("UPDATE basket SET closed=true WHERE id=$1", [id]);
    return id;
}
export async function receipt(owner, id) {
  const { rows } = await pool.query(
    `SELECT s.id AS suborder,s.stage,s.invoice_no,s.seller_id,s.seller_name AS seller,l.*,to_jsonb(doc)-'logo_png' AS invoice, (SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id,'number',c.number,'total',c.total_paise) ORDER BY c.number),'[]') FROM credit_document c WHERE c.suborder_id=s.id) AS credits FROM basket b JOIN purchase p ON p.id=b.id JOIN seller_order s ON s.purchase_id=p.id JOIN purchase_line l ON l.suborder_id=s.id JOIN invoice_document doc ON doc.suborder_id=s.id WHERE b.owner_hash=$1 AND p.id=$2 ORDER BY s.seller_name,l.offer_id`,
    [owner, id],
  );
  return rows;
}

export async function acceptAttempt(owner,basket,key,expected,outcome) {
  if(!["success","decline","delayed"].includes(outcome)) throw new CheckoutError("Choose a demo payment outcome.");
  return transaction(async c=>{
    const {rows:[cart]}=await c.query("SELECT closed FROM basket WHERE id=$1 AND owner_hash=$2 FOR UPDATE",[basket,owner]);
    if(!cart) throw new CheckoutError("Cart unavailable.");
    const {rows:[known]}=await c.query("SELECT * FROM demo_attempt WHERE basket_id=$1 AND (id=$2 OR state IN ('pending','confirmed')) ORDER BY (id=$2) DESC LIMIT 1",[basket,key]);
    if(known) return known;
    const {rows}=await c.query(lineQuery+" FOR SHARE OF o",[basket]);
    if(cart.closed || !rows.length || quote(rows)!==expected) throw new CheckoutError("Your price or delivery terms changed. Review your cart before confirming.");
    await checkTrading(c,rows.map(r=>r.id));
    if(rows.some(r=>r.units>r.available)) throw new CheckoutError("Stock changed. Review your cart.");
    const total=rows.reduce((n,r)=>n+r.units*(r.price_paise+r.shipping_paise),0);
    return (await c.query("INSERT INTO demo_attempt(id,basket_id,quote,accepted_paise,outcome) VALUES($1,$2,$3,$4,$5) RETURNING *",[key,basket,expected,total,outcome])).rows[0];
  });
}
export async function settleAttempt(owner,key) {
  return transaction(async c=>{
    const {rows:[a]}=await c.query("SELECT a.* FROM demo_attempt a JOIN basket b ON b.id=a.basket_id WHERE a.id=$1 AND b.owner_hash=$2 FOR UPDATE OF b,a",[key,owner]);
    if(!a) throw new CheckoutError("Attempt unavailable.");
    if(a.state!=="pending") return a;
    let state="confirmed", detail=null;
    await c.query("SAVEPOINT simulation");
    try {await capture(c,owner,a.basket_id,a.quote,a.outcome==="decline");}
    catch(error) {
      if(!(error instanceof CheckoutError)) throw error;
      await c.query("ROLLBACK TO simulation");
      detail=error.message;
      state=detail.startsWith("Demo payment declined")?"declined":"changed";
    }
    return (await c.query("UPDATE demo_attempt SET state=$2,detail=$3 WHERE id=$1 RETURNING *",[key,state,detail])).rows[0];
  });
}
export async function latestAttempt(owner,basket) {
  return (await pool.query("SELECT a.* FROM demo_attempt a JOIN basket b ON b.id=a.basket_id WHERE b.owner_hash=$1 AND ($2::uuid IS NULL OR b.id=$2) ORDER BY a.created_at DESC LIMIT 1",[owner,basket])).rows[0];
}

async function lockQuoteBasket(c,owner,basket) {
  const {rows:[b]}=await c.query("SELECT closed FROM basket WHERE id=$1 AND owner_hash=$2 FOR UPDATE",[basket,owner]);
  if(!b) throw new CheckoutError("Quotation unavailable.");
  return b;
}
async function checkPending(c,basket) {
  if((await c.query("SELECT 1 FROM demo_attempt WHERE basket_id=$1 AND state='pending'",[basket])).rowCount)
    throw new CheckoutError("Resolve the pending payment in your cart first.");
}
export async function issueQuotation(owner,basket,previous,discount=false) {
  return transaction(async c=>{
    const b=await lockQuoteBasket(c,owner,basket);
    if(b.closed) throw new CheckoutError("This cart has already been ordered.");
    await checkPending(c,basket);
    const {rows:[last]}=await c.query("SELECT id,revision FROM quotation WHERE basket_id=$1 ORDER BY revision DESC LIMIT 1",[basket]);
    if((last?.id??null)!==previous) throw new CheckoutError("A newer quotation is available. Review its terms.");
    const {rows}=await c.query(lineQuery+" FOR SHARE OF o",[basket]);
    await checkTrading(c,rows.map(r=>r.id));
    if(!rows.length || rows.some(line=>line.units>line.available)) throw new CheckoutError("Review availability in your cart before requesting a quotation.");
    return (await c.query("INSERT INTO quotation(basket_id,revision,lines,discount_policy) VALUES($1,$2,$3,$4) RETURNING id",[basket,(last?.revision??0)+1,JSON.stringify(allocateDiscount(rows,discount)),discount?"demo_one_percent":"none"])).rows[0].id;
  });
}
export async function quotationHistory(owner,basket) {
  return (await pool.query(`SELECT q.*,q.expires_at<=clock_timestamp() expired,b.closed,x.purchase_id FROM quotation q
    JOIN basket b ON b.id=q.basket_id LEFT JOIN quotation_conversion x ON x.quotation_id=q.id
    WHERE q.basket_id=$1 AND b.owner_hash=$2 ORDER BY revision DESC`,[basket,owner])).rows;
}
export async function convertQuotation(owner,basket,id) {
  return transaction(async c=>{
    const b=await lockQuoteBasket(c,owner,basket);
    const {rows:[q]}=await c.query(`SELECT q.*,q.expires_at<=clock_timestamp() expired,x.purchase_id FROM quotation q
      LEFT JOIN quotation_conversion x ON x.quotation_id=q.id WHERE q.basket_id=$1 ORDER BY revision DESC LIMIT 1`,[basket]);
    if(!q || q.id!==id) throw new CheckoutError("This quotation was superseded. Review the latest revision.");
    if(q.purchase_id) return q.purchase_id;
    if(b.closed) throw new CheckoutError("This cart has already been ordered.");
    if(q.expired) throw new CheckoutError("This quotation expired. Request a new revision.");
    await checkPending(c,basket);
    const {rows}=await c.query(lineQuery+" FOR UPDATE OF o",[basket]);
    const fields=["id","seller_id","variant_id","condition","units","shipping_paise","eta_min","eta_max"];
    if(rows.length!==q.lines.length || rows.some((r,i)=>fields.some(k=>r[k]!==q.lines[i][k])))
      throw new CheckoutError("Cart or delivery terms changed. Request a new revision.");
    await recordPurchase(c,basket,settlementLines(q.lines));
    const conversion=await c.query("INSERT INTO quotation_conversion(quotation_id,purchase_id) SELECT id,basket_id FROM quotation WHERE id=$1 AND expires_at>clock_timestamp() RETURNING purchase_id",[id]);
    if(!conversion.rowCount) throw new CheckoutError("This quotation expired. Request a new revision.");
    return basket;
  });
}
