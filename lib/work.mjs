import { pool, requireDemo } from "./db.mjs";
import {
  randomBytes,
  createHash,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { readFileSync } from "node:fs";
const hash = (x) => createHash("sha256").update(x).digest("hex");
const sign = (x) =>
  createHmac(
    "sha256",
    process.env.CART_SESSION_SECRET ||
      readFileSync(".local/cart-session-key", "utf8"),
  )
    .update("staff-v1:" + x)
    .digest("hex");
export async function issueCode(account) {
  requireDemo();
  const code = randomBytes(24).toString("hex");
  const result = await pool.query(
    "INSERT INTO staff_grant SELECT $1,id,now()+interval '5 minutes' FROM staff_account WHERE enabled AND id=$2",
    [hash(code), account],
  );
  if (!result.rowCount) throw Error("Unknown account");
  return code;
}
export async function redeem(code) {
  requireDemo();
  const {
    rows: [row],
  } = await pool.query(
    "DELETE FROM staff_grant WHERE digest=$1 AND expires>now() RETURNING account_id",
    [hash(code)],
  );
  if (!row) return null;
  const claims = row.account_id + "." + (Date.now() + 3600000);
  return claims + "." + sign(claims);
}
export function account(token) {
  const match = /^([a-z-]+)\.(\d{13})\.([0-9a-f]{64})$/.exec(token || "");
  if (!match || Number(match[2]) <= Date.now()) return null;
  return timingSafeEqual(
    Buffer.from(match[3]),
    Buffer.from(sign(match[1] + "." + match[2])),
  )
    ? match[1]
    : null;
}
const scope = `a.enabled AND (a.role='admin' OR (a.seller_id=s.seller_id AND ((a.role='operator' AND m.kind='first_party') OR (a.role='seller' AND m.kind='third_party'))))`;
export async function queue(token) {
  const who = account(token);
  const {
    rows: [actor],
  } = await pool.query(
    "SELECT id,role FROM staff_account WHERE enabled AND id=$1",
    [who],
  );
  if (!actor) return null;
  const { rows } = await pool.query(
    `SELECT s.id,s.seller_name,s.invoice_no,s.stage,p.placed_at,
 (SELECT jsonb_agg(jsonb_build_object('title',title,'colour',colour,'units',units) ORDER BY offer_id) FROM purchase_line WHERE suborder_id=s.id) items
 FROM staff_account a JOIN seller_order s ON true JOIN seller m ON m.id=s.seller_id JOIN purchase p ON p.id=s.purchase_id WHERE a.id=$1 AND ${scope} ORDER BY p.placed_at DESC,s.invoice_no`,
    [who],
  );
  return { actor, rows };
}
export const nextStage = {
  Reserved: "Packed",
  Packed: "Dispatched",
  Dispatched: "Delivered",
};
export async function advance(token, id, expected) {
  requireDemo();
  const next = Object.hasOwn(nextStage, expected) ? nextStage[expected] : null;
  if (!next) return false;
  const result = await pool.query(
    `UPDATE seller_order s SET stage=$4 FROM staff_account a,seller m WHERE a.id=$1 AND m.id=s.seller_id AND ${scope} AND s.id=$2 AND s.stage=$3`,
    [account(token), id, expected, next],
  );
  return result.rowCount === 1;
}
