import {pool,requireDemo} from "../lib/db.mjs";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
requireDemo();
if(process.env.DISPOSABLE_CHECKOUT_DB!=="yes") throw Error("Disposable DB required");
const c=await pool.connect(),id=randomUUID();
try {
 await c.query("BEGIN");
 await c.query("INSERT INTO product(id,name,description) VALUES ($1,'Indexfixture','silvermark')",[id]);
 const hits=async word=>(await c.query("SELECT id FROM product WHERE id=$1 AND search_text @@ plainto_tsquery('simple',$2)",[id,word])).rowCount;
 assert.equal(await hits("silvermark"),1);
 await c.query("UPDATE product SET description='goldmark' WHERE id=$1",[id]);
 assert.equal(await hits("silvermark"),0);assert.equal(await hits("goldmark"),1);
 await c.query("REINDEX INDEX product_search_text");
 assert.equal(await hits("goldmark"),1);
 await c.query("DELETE FROM product WHERE id=$1",[id]);assert.equal(await hits("goldmark"),0);
} finally {await c.query("ROLLBACK");c.release();await pool.end();}
