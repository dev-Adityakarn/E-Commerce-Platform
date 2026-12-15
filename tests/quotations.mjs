import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdirSync} from "node:fs";
import {chromium} from "playwright-core";
import {pool,requireDemo} from "../lib/db.mjs";
import {addItem,review,issueQuotation,convertQuotation,quotationHistory} from "../lib/checkout.mjs";
requireDemo();
if(process.env.DISPOSABLE_CHECKOUT_DB!=="yes") throw Error("Disposable demo database required");
const url=process.env.TEST_URL,dir=process.env.SCREENSHOT_DIR||".local/quotes";
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});
try {
 const context=await browser.newContext({viewport:{width:390,height:844}});
 const page=await context.newPage();
 await page.goto(url+"/products/field-notes");
 await page.getByRole("button",{name:"Add to cart"}).click();
 await page.getByRole("link",{name:"Review a fixed-price quotation"}).click();
 await page.getByRole("button",{name:"Get quotation"}).press("Enter");
 await page.getByRole("heading",{name:"Revision 1"}).waitFor();
 const basket=page.url().split("/").at(-1);
 const {rows:[b]}=await pool.query("SELECT owner_hash FROM basket WHERE id=$1",[basket]);
 const [first]=await quotationHistory(b.owner_hash,basket);
 const before=(await pool.query("SELECT quantity FROM stock WHERE offer_id='fm'")).rows[0].quantity;
 await assert.rejects(convertQuotation(randomUUID(),basket,first.id),/unavailable/);
 const outsider=await browser.newPage();
 assert.equal((await outsider.goto(page.url())).status(),404);
 await page.screenshot({path:dir+"/quote-390.png",fullPage:true});
 const stale=await page.context().newPage();await stale.goto(page.url());
 await page.getByRole("button",{name:"Request new revision"}).click();
 await page.getByRole("heading",{name:"Revision 2"}).waitFor();
 await stale.getByRole("button",{name:"Accept quote and place test order"}).click();
 await stale.getByRole("alert").filter({hasText:"superseded"}).waitFor();
 await stale.locator("summary").filter({hasText:"Superseded"}).click();
 await stale.setViewportSize({width:1440,height:900});
 await stale.screenshot({path:dir+"/quote-history-1440.png",fullPage:true});
 const [second]=await quotationHistory(b.owner_hash,basket);
 await pool.query("UPDATE offer SET price_paise=price_paise+7500 WHERE id='fm'");
 try {
   const result=await Promise.all([convertQuotation(b.owner_hash,basket,second.id),convertQuotation(b.owner_hash,basket,second.id)]);
   assert.deepEqual(result,[basket,basket]);
   await page.getByRole("button",{name:"Accept quote and place test order"}).click();
   await page.waitForURL("**/orders/"+basket);
   const {rows:[line]}=await pool.query("SELECT l.price_paise FROM purchase_line l JOIN seller_order s ON s.id=l.suborder_id WHERE s.purchase_id=$1",[basket]);
   assert.equal(line.price_paise,first.lines[0].price_paise);
   assert.equal((await pool.query("SELECT quantity FROM stock WHERE offer_id='fm'")).rows[0].quantity,before-1);
   assert.equal((await pool.query("SELECT count(*)::int n FROM fixture_event WHERE sale_id=$1 AND kind='payment'",[basket])).rows[0].n,1);
 } finally {await pool.query("UPDATE offer SET price_paise=price_paise-7500 WHERE id='fm'");}
 const owner=randomUUID();await addItem(owner,"pc");const cart=await review(owner);
 const expired=(await pool.query("INSERT INTO quotation(basket_id,revision,issued_at,expires_at,lines) VALUES($1,1,now()-interval '1 hour',now()-interval '45 minutes',$2) RETURNING id",[cart.id,JSON.stringify(cart.lines)])).rows[0];
 await assert.rejects(convertQuotation(owner,cart.id,expired.id),/expired/);
 const reissued=await issueQuotation(owner,cart.id,expired.id);
 await pool.query("UPDATE offer SET eta_max=eta_max+1 WHERE id='pc'");
 try {await assert.rejects(convertQuotation(owner,cart.id,reissued),/delivery terms changed/);}
 finally {await pool.query("UPDATE offer SET eta_max=eta_max-1 WHERE id='pc'");}
 const qty=(await pool.query("SELECT quantity FROM stock WHERE offer_id='pc'")).rows[0].quantity;
 await pool.query("UPDATE stock SET quantity=0 WHERE offer_id='pc'");
 try {await assert.rejects(convertQuotation(owner,cart.id,reissued),/Stock changed/);}
 finally {await pool.query("UPDATE stock SET quantity=$1 WHERE offer_id='pc'",[qty]);}
 assert.equal((await pool.query("SELECT count(*)::int n FROM purchase WHERE id=$1",[cart.id])).rows[0].n,0);
 console.log("Quote history, stale browser, owner isolation, expiry, stock/delivery rollback, concurrent conversion, agreed price, single stock/capture passed.");
} finally {await browser.close();await pool.end();}
