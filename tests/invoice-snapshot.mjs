import assert from "node:assert/strict";
import {pool,requireDemo} from "../lib/db.mjs";
requireDemo();
if(process.env.DISPOSABLE_CHECKOUT_DB!=="yes") throw Error("Disposable DB required");
try {
 const {rows:[order]}=await pool.query("SELECT id FROM purchase ORDER BY placed_at LIMIT 1");
 assert.ok(order,"Run a checkout first");
 const docs=async()=>(await pool.query("SELECT d.* FROM invoice_document d JOIN seller_order s ON s.id=d.suborder_id WHERE s.purchase_id=$1 ORDER BY number",[order.id])).rows;
 const before=await docs();assert.ok(before.length);
 await Promise.all([1,2].map(()=>pool.query("SELECT issue_demo_invoices($1)",[order.id])));
 assert.deepEqual(await docs(),before);
 const c=await pool.connect();
 try {await c.query("BEGIN");await c.query("UPDATE seller_order SET seller_name='Changed after issuance' WHERE purchase_id=$1",[order.id]);
 assert.equal((await c.query("SELECT issuer FROM invoice_document WHERE suborder_id=$1",[before[0].suborder_id])).rows[0].issuer,before[0].issuer);
 await assert.rejects(c.query("UPDATE invoice_document SET issuer='Changed' WHERE suborder_id=$1",[before[0].suborder_id]));}
 finally {await c.query("ROLLBACK");c.release();}
 console.log("Stable invoice document, concurrent issuance retry and immutable seller snapshot passed.");
}finally{await pool.end();}
