import { simulatePayout } from "../lib/purchase-finance.mjs";
import { pool } from "../lib/db.mjs";
try {
  await simulatePayout(process.argv[2], process.argv[3]);
  console.log("Synthetic payout recorded.");
} finally {
  await pool.end();
}
