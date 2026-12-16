import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdirSync} from "node:fs";
import {chromium} from "playwright-core";
import {pool,requireDemo} from "../lib/db.mjs";
import {recordScan,buyerPackages,splitPackage} from "../lib/parcels.mjs";
import {issueCode,redeem} from "../lib/work.mjs";
import {cancelUnit} from "../lib/cancellations.mjs";
import {addItem,checkout,review} from "../lib/checkout.mjs";


requireDemo();
if(process.env.DISPOSABLE_CHECKOUT_DB!=="yes")throw Error("Disposable DB required");
const url=process.env.TEST_URL,dir=process.env.SCREENSHOT_DIR||".local/parcels";mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium"});
try{
 const buyer=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
 await pool.query("UPDATE stock SET quantity=1 WHERE offer_id='pm'");
 await pool.query("INSERT INTO warehouse VALUES('z-paper','paper'); INSERT INTO stock VALUES('pm','z-paper','paper',5)");
 for(const name of ["Folio Supply","Paper & Pencil","Paper & Pencil"]){
  await buyer.goto(url+"/products/field-notes");await buyer.getByRole("radio",{name:new RegExp(name)}).check();
  await buyer.getByRole("button",{name:"Add to cart"}).click();await buyer.waitForURL("**/cart");
 }
 await buyer.getByRole("button",{name:"Place test order"}).click();await buyer.waitForURL("**/orders/*");
 const order=buyer.url().split("/").at(-1);
 const {rows:[{owner_hash:owner}]}=await pool.query("SELECT owner_hash FROM basket WHERE id=$1",[order]);
 const packages=await buyerPackages(owner,order),paper=packages.find(p=>p.seller_id==="paper"),other=packages.find(p=>p.seller_id==="folio");
 const token=await redeem(await issueCode("paper-team")),line=paper.items[0].line;
 const separated=await splitPackage(token,paper.id,line,1);
 const scan=id=>recordScan({suborder_id:id,event_id:randomUUID(),kind:"Picked up",occurred_at:new Date().toISOString()});
 const cancel=(parcel,n)=>cancelUnit(owner,order,parcel,line,n);
 const stock=async()=>(await pool.query("SELECT offer_id,warehouse_id,quantity FROM stock ORDER BY offer_id,warehouse_id")).rows;
 const before=await stock();
 await assert.rejects(cancelUnit(randomUUID(),order,separated,line,2),/unavailable/);
 await assert.rejects(cancel(other.id,2),/assignment changed/);await assert.rejects(cancel(paper.id,2),/assignment changed/);
 await scan(paper.id);await assert.rejects(cancel(paper.id,1),/Dispatch/);
 await buyer.getByRole("link",{name:"Returns and refunds"}).click();
 const second=buyer.getByRole("region",{name:"Unit 2",exact:true});await second.getByRole("button",{name:"Cancel unit 2"}).press("Enter");
 await buyer.getByText(/Unit cancelled. Your sample credit note/).waitFor();
 assert.equal(await cancel(separated,2),false);await assert.rejects(scan(separated),/cancelled/);
 const after=await stock();assert.deepEqual(after,before.map(r=>r.warehouse_id==="z-paper"?{...r,quantity:r.quantity+1}:r));
 const {rows:[credit]}=await pool.query("SELECT r.ordinal,d.total_paise FROM unit_redemption r JOIN credit_document d ON d.id=r.credit_id WHERE r.line_id=$1",[line]);assert.deepEqual(credit,{ordinal:2,total_paise:"83850"});
 assert.equal((await pool.query("SELECT count(*)::int n FROM fixture_journal WHERE sale_id=$1 AND cash<0",[order])).rows[0].n,1);
 assert.deepEqual((await buyerPackages(owner,order)).find(p=>p.id===other.id),other);
 const documentLink=await second.getByRole("link",{name:"Download sample credit note"}).getAttribute("href");
 const pdf=await buyer.request.get(url+documentLink);assert.equal(pdf.status(),200);assert.ok((await pdf.body()).subarray(0,4).equals(Buffer.from("%PDF")));
 await buyer.screenshot({path:dir+"/cancelled-unit-390.png",fullPage:true});
 const ctx=await browser.newContext({viewport:{width:1440,height:900}});await ctx.addCookies([{name:"folio_staff",value:token,url:url+"/work"}]);const staff=await ctx.newPage();
 await staff.goto(url+"/work/returns");assert.equal(await staff.getByRole("button",{name:/Cancel unit/}).count(),0);
 assert.equal(await staff.locator("section.parcel").filter({hasText:"Folio Supply"}).count(),0);
 await staff.screenshot({path:dir+"/seller-cancellation-1440.png",fullPage:true});
 for(const p of [buyer,staff])assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 async function single(){
  const account=randomUUID();await addItem(account,"fm");const cart=await review(account);await checkout(account,cart.id,cart.quote);
  const [p]=await buyerPackages(account,cart.id);return {p,cancel:()=>cancelUnit(account,cart.id,p.id,p.items[0].line,1)};
 }
 const replay=await single();assert.deepEqual((await Promise.all([replay.cancel(),replay.cancel()])).sort(),[false,true]);
 const race=await single(),results=await Promise.allSettled([scan(race.p.id),race.cancel()]);assert.equal(results.filter(x=>x.status==="fulfilled").length,1);
 const partialOwner=randomUUID();await addItem(partialOwner,"fm");await addItem(partialOwner,"fm");
 const partialCart=await review(partialOwner);await checkout(partialOwner,partialCart.id,partialCart.quote);
 const [partial]=await buyerPackages(partialOwner,partialCart.id);const partialLine=partial.items[0].line;
 assert.ok(await cancelUnit(partialOwner,partialCart.id,partial.id,partialLine,2));await scan(partial.id);
 const [remaining]=await buyerPackages(partialOwner,partialCart.id);assert.equal(remaining.items[0].units,1);assert.equal(remaining.status,"Picked up");
 await assert.rejects(cancelUnit(partialOwner,partialCart.id,partial.id,partialLine,1),/Dispatch/);
 console.log("Package-scoped cancellation, two warehouse sources, ₹838.50 credit, seller and sibling isolation, replay, stale forms and dispatch race passed.");
}finally{await browser.close();await pool.end();}
