import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdirSync} from "node:fs";
import {chromium} from "playwright-core";
import {pool,requireDemo} from "../lib/db.mjs";
import {recordScan,buyerPackages,splitPackage} from "../lib/parcels.mjs";
import {issueCode,redeem} from "../lib/work.mjs";
import {exchange} from "../lib/exchanges.mjs";
import {addItem,review,checkout} from "../lib/checkout.mjs";
import {replacement} from "../lib/replacements.mjs";


requireDemo();
if(process.env.DISPOSABLE_CHECKOUT_DB!=="yes")throw Error("Disposable DB required");
const url=process.env.TEST_URL,dir=process.env.SCREENSHOT_DIR||".local/parcels";mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium"});
try{
 const buyer=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
 await pool.query("UPDATE stock SET quantity=2 WHERE offer_id='pm'");
 for(const name of ["Folio Supply","Paper & Pencil","Paper & Pencil"]){
  await buyer.goto(url+"/products/field-notes");await buyer.getByRole("radio",{name:new RegExp(name)}).check();
  await buyer.getByRole("button",{name:"Add to cart"}).click();await buyer.waitForURL("**/cart");
 }
 await buyer.getByRole("button",{name:"Place test order"}).click();await buyer.waitForURL("**/orders/*");
 const order=buyer.url().split("/").at(-1);
 const {rows:[{owner_hash:owner}]}=await pool.query("SELECT owner_hash FROM basket WHERE id=$1",[order]);
 const paper=(await buyerPackages(owner,order)).find(p=>p.seller_id==="paper"),line=paper.items[0].line;
 const token=await redeem(await issueCode("paper-team"));
 const sibling=await splitPackage(token,paper.id,line,1);
 for(const [id,kind] of [[paper.id,"Delivered"],[sibling,"Picked up"]])await recordScan({event_id:randomUUID(),suborder_id:id,kind,occurred_at:new Date().toISOString()});

 const arg={order,owner,token,parcel:paper.id,line,ordinal:1};
 const run=(step,over={})=>replacement({...arg,step,...over});
 const invoices=async()=>(await pool.query("SELECT to_jsonb(d) snapshot FROM invoice_document d ORDER BY suborder_id")).rows;
 const originals=await invoices();
 await run(1);await run(2);await run(3,{warehouse:"p-del"});
 const perform=(action,extra={})=>exchange(owner,{...arg,action,offer:"pc",...extra});
 await assert.rejects(perform("quote",{offer:"fc"}),/original seller/);
 await assert.rejects(exchange(randomUUID(),{...arg,action:"quote",offer:"pc"}),/unavailable/);
 await buyer.getByRole("link",{name:"Returns and refunds"}).click();
 const request=buyer.getByRole("button",{name:"Review exchange price"}),accept=buyer.getByRole("button",{name:"Accept exchange"});
 await request.press("Enter");await accept.waitFor();await buyer.screenshot({path:dir+"/exchange-quote-390.png",fullPage:true});
 await buyer.getByRole("button",{name:"Decline quote"}).press("Enter");await buyer.getByText(/Declined · Original freight/).waitFor();
 assert.equal((await pool.query("SELECT max(step) n FROM replacement_event")).rows[0].n,3);
 await request.press("Enter");await buyer.getByRole("button",{name:"Simulate payment failure"}).press("Enter");await buyer.getByText(/Payment failed · Original freight/).waitFor();
 assert.equal((await pool.query("SELECT count(*)::int n FROM replacement_event WHERE shipment IS NOT NULL")).rows[0].n,0);
 await request.press("Enter");await accept.waitFor();
 await pool.query("UPDATE offer SET price_paise=82900 WHERE id='pc'");await accept.press("Enter");await buyer.getByText(/Variant or price changed/).waitFor();
 await buyer.getByRole("button",{name:"Refresh exchange quote"}).press("Enter");await buyer.getByText(/Clay · ₹829.00/).first().waitFor();await buyer.getByText("Quote ready",{exact:true}).waitFor();await pool.query("UPDATE stock SET quantity=0 WHERE offer_id='pc'");
 await accept.press("Enter");await buyer.getByText(/no spare for the selected variant/).waitFor();
 await pool.query("UPDATE stock SET quantity=1 WHERE offer_id='pc'");
 const quote=(await pool.query("SELECT id FROM exchange_quote ORDER BY created_at DESC LIMIT 1")).rows[0].id;
 await Promise.all([accept.press("Enter"),perform("accept",{quote})]);await buyer.getByText(/Accepted · Original freight/).waitFor();
 assert.equal(await perform("accept",{quote}),"Accepted");
 async function postings(id){return (await pool.query("SELECT cash::int,commission::int,payable::int FROM fixture_journal WHERE sale_id=$1 AND event_key LIKE 'exchange:%'",[id])).rows;}
 assert.deepEqual(await postings(order),[{cash:2950,commission:-148,payable:-2802}]);
 assert.equal((await pool.query("SELECT quantity FROM stock WHERE offer_id='pc'")).rows[0].quantity,0);
 assert.equal((await pool.query("SELECT quantity FROM stock WHERE offer_id='fc'")).rows[0].quantity,5);
 await buyer.getByRole("link",{name:"← Receipt"}).click();await buyer.getByText("Exchange collection ₹29.50").waitFor();
 assert.deepEqual(await invoices(),originals);await run(5);await run(6);
 const ctx=await browser.newContext({viewport:{width:1440,height:900}});await ctx.addCookies([{name:"folio_staff",value:token,url:url+"/work"}]);
 const staff=await ctx.newPage();await staff.goto(url+"/work/returns");await staff.getByText("Variant exchange · Clay",{exact:true}).waitFor();await staff.screenshot({path:dir+"/exchange-accepted-1440.png",fullPage:true});
 for(const p of [buyer,staff])assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 for(const [price,delta] of [[79950,0],[74950,-5000]]){
  await pool.query("UPDATE stock SET quantity=2 WHERE offer_id IN ('pc','pm')");await pool.query("UPDATE offer SET price_paise=$1 WHERE id='pc'",[price]);
  const key=randomUUID();await addItem(key,"pm");const cart=await review(key);await checkout(key,cart.id,cart.quote);
  const [p]=await buyerPackages(key,cart.id);await recordScan({suborder_id:p.id,kind:"Delivered",event_id:randomUUID(),occurred_at:new Date().toISOString()});
  const a={owner:key,token,order:cart.id,line:p.items[0].line,ordinal:1,parcel:p.id,warehouse:"p-del",offer:"pc"};
  for(const step of [1,2,3])await replacement({...a,step});
  await exchange(key,{...a,action:"quote"});const id=(await pool.query("SELECT id FROM exchange_quote WHERE line_id=$1",[a.line])).rows[0].id;
  await Promise.all([1,2].map(()=>exchange(key,{...a,action:"accept",quote:id})));
  assert.deepEqual(await postings(cart.id),delta?[{cash:-5000,commission:250,payable:4750}]:[]);
 }
 console.log("Positive, zero and negative adjustments, decline, simulated failure, repricing, stock loss, ownership, replay, concurrent acceptance, shipment, original invoices and balanced postings passed.");
}finally{await browser.close();await pool.end();}
