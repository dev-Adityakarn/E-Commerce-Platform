import {verifyCredits} from "./credit-document-checks.mjs";
import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {mkdirSync} from "node:fs";
import {pool,requireDemo} from "../lib/db.mjs";
import {refundOne,balances} from "../lib/purchase-finance.mjs";
import {allocateDiscount} from "../lib/quote-discount.mjs";
requireDemo();
if(process.env.DISPOSABLE_CHECKOUT_DB!=="yes") throw Error("Disposable DB required");
const tied=allocateDiscount(["z","a"].map(id=>({id,units:1,price_paise:150})),true);
assert.deepEqual(tied.map(x=>x.discount_extra_units),[0,1]);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});
try {
 const p=await browser.newPage({viewport:{width:390,height:844}});
 for(const ext of [false,true,true]){
   await p.goto(process.env.TEST_URL+"/products/field-notes");
   if(ext)await p.getByRole("radio",{name:/Paper & Pencil/}).check();
   await p.getByRole("button",{name:"Add to cart"}).click();await p.waitForURL("**/cart");
 }
 await p.getByRole("link",{name:"Review a fixed-price quotation"}).click();
 await p.getByRole("checkbox",{name:/1% item discount/}).check();
 await p.getByRole("button",{name:"Get quotation"}).click();
 await p.getByText("₹2,501.52",{exact:true}).waitFor();
 await p.getByText(/Demo item discount.*24.48/).waitFor();
 await p.getByRole("button",{name:"Accept quote and place test order"}).click();
 await p.waitForURL("**/orders/*");const id=p.url().split("/").at(-1);
 await p.setViewportSize({width:1440,height:900});
 for(const summary of await p.locator(".parcel summary").all()) await summary.click();
 await p.getByText(/includes ₹8.00 discount per unit/).waitFor();
 const dir=process.env.SCREENSHOT_DIR||".local/quotes";mkdirSync(dir,{recursive:true});
 await p.screenshot({path:dir+"/discount-invoices-1440.png",fullPage:true});
 const {rows:[b]}=await pool.query("SELECT owner_hash FROM basket WHERE id=$1",[id]);
 const {rows:[line]}=await pool.query("SELECT l.id FROM purchase_line l JOIN seller_order s ON s.id=l.suborder_id WHERE s.purchase_id=$1 AND l.offer_id='pm' AND l.unit_discount_paise=800",[id]);
 const docs=async()=>(await pool.query("SELECT d.* FROM invoice_document d JOIN seller_order s ON s.id=d.suborder_id WHERE s.purchase_id=$1 ORDER BY number",[id])).rows;
 const original=await docs();
 assert.equal(original.length,2);
 assert.equal(original.reduce((s,d)=>s+Number(d.total_paise),0),250152);
 await refundOne(b.owner_hash,id,line.id,0);await refundOne(b.owner_hash,id,line.id,0);
 assert.equal((await balances(id)).reduce((s,x)=>s+Number(x.cash),0),250152-83050);
 assert.deepEqual(await docs(),original);
 await verifyCredits(browser,p,id,b.owner_hash,dir);
 console.log("1% fixture: ₹24.48 allocated; ₹2,501.52 paid; ₹830.50 one-unit refund, replay and both original invoices verified.");
}finally{await browser.close();await pool.end();}
