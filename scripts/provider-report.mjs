// Local simulator transport. A report records an observation only.
import {readFileSync} from "node:fs";
import {receiveReport,signReport} from "../lib/provider.mjs";
import {pool} from "../lib/db.mjs";
try {
 const report=JSON.parse(readFileSync(process.argv[2],"utf8"));
 console.log(await receiveReport(report,signReport(report)));
} finally {await pool.end();}
