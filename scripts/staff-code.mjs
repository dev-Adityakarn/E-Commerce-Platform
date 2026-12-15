import { issueCode } from "../lib/work.mjs";
import { pool } from "../lib/db.mjs";
try {
  console.log(await issueCode(process.argv[2]));
} finally {
  await pool.end();
}
