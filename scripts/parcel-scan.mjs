import {readFileSync} from "node:fs";
import {recordScan} from "../lib/parcels.mjs";
import {pool} from "../lib/db.mjs";
try{console.log(await recordScan(JSON.parse(readFileSync(process.argv[2],"utf8")))?"Scan recorded":"Scan already recorded");}
finally{await pool.end();}
