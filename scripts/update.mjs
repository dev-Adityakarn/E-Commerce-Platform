import { pool, requireDemo } from "../lib/db.mjs";
requireDemo();
const [price, quantity] = process.argv.slice(2).map(Number);
if (
  !Number.isSafeInteger(price) ||
  price <= 0 ||
  !Number.isSafeInteger(quantity) ||
  quantity < 0
)
  throw Error("Usage: npm run demo:update -- <price in paise> <quantity>");
const client = await pool.connect();
try {
  await client.query("BEGIN");
  const offer = await client.query(
    "UPDATE offer SET price_paise=$1 WHERE seller_id='paper' AND merchant_sku='A5-M' RETURNING id",
    [price],
  );
  const stock = await client.query(
    "UPDATE stock SET quantity=$1 WHERE offer_id=$2 AND warehouse_id='p-del' AND seller_id='paper'",
    [quantity, offer.rows[0].id],
  );
  if (stock.rowCount !== 1) throw Error("Expected one stock record");
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
