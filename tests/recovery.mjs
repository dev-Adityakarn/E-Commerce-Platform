import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdirSync} from "node:fs";
import {chromium} from "playwright-core";
import {pool,requireDemo} from "../lib/db.mjs";
import {settleAttempt,addItem,review,acceptAttempt} from "../lib/checkout.mjs";
requireDemo();
if(process.env.DISPOSABLE_CHECKOUT_DB!=="yes") throw Error("Use a disposable demo database");
const url=process.env.TEST_URL,dir=process.env.SCREENSHOT_DIR||".local/recovery";
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});
try {
 const page=await browser.newPage();
 for(const width of [390,1440]){
   await page.setViewportSize({width,height:900});
   await page.goto(url);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.screenshot({path:dir+"/storefront-"+width+".png",fullPage:true});
   await page.goto(url+"/products/field-notes");
   await page.screenshot({path:dir+"/product-"+width+".png",fullPage:true});
 }
 await page.setViewportSize({width:390,height:844});
 async function add(merchant){
   await page.goto(url+"/products/field-notes");
   if(merchant) await page.getByRole("radio",{name:/Paper & Pencil/}).check();
   await page.getByRole("button",{name:"Add to cart"}).click();
   await page.waitForURL("**/cart");
 }
 await add(false);await add(true);
 const basket=await page.locator('input[name="cart"]').inputValue();
 const stock=async()=>(await pool.query("SELECT offer_id,quantity FROM stock WHERE offer_id IN ('fm','pm') ORDER BY offer_id")).rows;
 const before=await stock();
 await page.getByRole("combobox").selectOption("delayed");
 await page.getByRole("button",{name:"Place test order"}).press("Enter");
 const check=page.getByRole("button",{name:"Check again"});
 await check.waitFor();
 assert.ok(await check.evaluate(el=>el===document.activeElement));
 assert.equal(await page.getByRole("button",{name:"Place test order"}).count(),0);
 assert.deepEqual(await stock(),before);
 const {rows:[attempt]}=await pool.query("SELECT * FROM demo_attempt WHERE basket_id=$1",[basket]);
 assert.equal(attempt.state,"pending");assert.equal(Number(attempt.accepted_paise),168750);
 await assert.rejects(settleAttempt(randomUUID(),attempt.id),/unavailable/);
 await page.screenshot({path:dir+"/pending-390.png",fullPage:true});
 let dropped;
 const lost=new Promise((r)=>{dropped=r});
 await page.route("**/cart",async route=>{
   if(route.request().method()!=="POST") return route.continue();
   await route.fetch({maxRedirects:0});
   await route.abort("failed");
   dropped();
 });
 await check.press("Enter");await lost;
 await page.unroute("**/cart");
 const recoveryLink=page.getByRole("link",{name:"Check payment status"});
 await recoveryLink.waitFor();await recoveryLink.press("Enter");
 await page.getByRole("link",{name:"Open original receipt"}).click();
 await page.waitForURL("**/orders/"+basket);
 assert.equal(await page.locator("section.parcel").count(),2);
 const {rows:[owned]}=await pool.query("SELECT owner_hash FROM basket WHERE id=$1",[basket]);
 await Promise.all([settleAttempt(owned.owner_hash,attempt.id),settleAttempt(owned.owner_hash,attempt.id)]);
 assert.deepEqual(await stock(),before.map(x=>({...x,quantity:x.quantity-1})));
 assert.equal((await pool.query("SELECT count(*)::int n FROM fixture_event WHERE sale_id=$1 AND kind='payment'",[basket])).rows[0].n,1);
 await page.setViewportSize({width:1440,height:900});await page.screenshot({path:dir+"/recovered-1440.png",fullPage:true});
 const owner=randomUUID();await addItem(owner,"fc");const cart=await review(owner);
 const a=await acceptAttempt(owner,cart.id,randomUUID(),cart.quote,"decline");
 assert.equal((await settleAttempt(owner,a.id)).state,"declined");
 await pool.query("UPDATE offer SET eta_max=eta_max+1 WHERE id='fc'");
 await assert.rejects(acceptAttempt(owner,cart.id,randomUUID(),cart.quote,"success"),/terms changed/);
 const latest=await review(owner);
 const retry=await acceptAttempt(owner,cart.id,randomUUID(),latest.quote,"success");
 assert.equal((await settleAttempt(owner,retry.id)).state,"confirmed");
 console.log("Pending focus, signed ownership, dropped post-commit response, original mixed receipt, single payment, exact stock, decline and delivery revalidation passed.");
} finally {await browser.close();await pool.end();}
