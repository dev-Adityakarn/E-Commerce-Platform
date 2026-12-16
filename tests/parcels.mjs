import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdirSync} from "node:fs";
import {chromium} from "playwright-core";
import {pool,requireDemo} from "../lib/db.mjs";
import {recordScan,buyerPackages,staffPackages,handleHelp,openHelp} from "../lib/parcels.mjs";
import {issueCode,redeem} from "../lib/work.mjs";
requireDemo();
if(process.env.DISPOSABLE_CHECKOUT_DB!=="yes")throw Error("Disposable DB required");
const url=process.env.TEST_URL,dir=process.env.SCREENSHOT_DIR||".local/parcels";mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium"});
try{
 const buyer=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
 await pool.query("UPDATE stock SET quantity=3 WHERE offer_id='bm'");
 for(const name of ["Folio Supply","Paper & Pencil","Bindery House"]){
  await buyer.goto(url+"/products/field-notes");await buyer.getByRole("radio",{name:new RegExp(name)}).check();
  await buyer.getByRole("button",{name:"Add to cart"}).click();await buyer.waitForURL("**/cart");
 }
 // The order and its invoice snapshots predate all scans in this historical fixture.
 await pool.query("ALTER TABLE purchase ALTER COLUMN placed_at SET DEFAULT now()-interval '6 days'");
 try{await buyer.getByRole("button",{name:"Place test order"}).click();await buyer.waitForURL("**/orders/*");}
 finally{await pool.query("ALTER TABLE purchase ALTER COLUMN placed_at SET DEFAULT now()");}
 const order=buyer.url().split("/").at(-1);
 const {rows:[{owner_hash:owner}]}=await pool.query("SELECT owner_hash FROM basket WHERE id=$1",[order]);
 const ids=Object.fromEntries((await buyerPackages(owner,order)).map(p=>[p.seller_id,p.id]));
 const scan=(store,kind,hours)=>({event_id:randomUUID(),suborder_id:ids[store],kind,occurred_at:new Date(Date.now()-hours*3600000).toISOString()});
 await recordScan(scan("folio","Delivered",8));
 const late=scan("folio","Picked up",90);
 assert.deepEqual((await Promise.all([recordScan(late),recordScan(late)])).sort(),[false,true]);
 await assert.rejects(recordScan({...late,kind:"Delayed"}),/Conflicting/);
 await recordScan(scan("paper","Picked up",98));await recordScan(scan("paper","Delayed",60));
 await recordScan(scan("paper","Feed unavailable",1));await recordScan(scan("bind","Label created",1));
 const parcels=await buyerPackages(owner,order),paper=parcels.find(p=>p.seller_id==="paper"),folio=parcels.find(p=>p.seller_id==="folio");
 assert.equal(paper.stale,true);assert.equal(paper.unavailable,true);assert.equal(paper.status,"Delayed");
 assert.equal(folio.status,"Delivered");assert.equal(folio.events.length,2);
 assert.ok(new Date(folio.events[1].received_at)>new Date(folio.events[1].occurred_at));
 await buyer.getByRole("link",{name:"Track your packages"}).click();await buyer.getByRole("heading",{name:"Awaiting pickup"}).waitFor();
 const outside=await browser.newPage();assert.equal((await outside.goto(buyer.url())).status(),404);
 assert.equal(await openHelp(randomUUID(),order,paper.id),false);
 await buyer.getByRole("button",{name:"Request delivery help"}).press("Enter");
 await buyer.getByText("Support case · Open").waitFor();assert.equal(await openHelp(owner,order,paper.id),false);
 assert.equal(await buyer.locator("section.parcel h2").first().innerText(),"Delayed");
 await buyer.screenshot({path:dir+"/buyer-packages-390.png",fullPage:true});
 await buyer.setViewportSize({width:1440,height:900});
 const desktopCards=await buyer.locator(".packagegrid section").evaluateAll(els=>els.map(el=>el.getBoundingClientRect().top));
 assert.equal(new Set(desktopCards).size,1);
 await buyer.screenshot({path:dir+"/buyer-packages-1440.png",fullPage:true});
 await buyer.setViewportSize({width:390,height:844});
 const tokens={};
 for(const [login,store] of [["paper-team","paper"],["bind-team","bind"],["store-ops","folio"]]){
  const token=tokens[store]=await redeem(await issueCode(login));
  assert.deepEqual((await staffPackages(token)).filter(p=>p.purchase_id===order).map(p=>p.id),[ids[store]]);
 }
 assert.equal(await handleHelp(tokens.bind,paper.id,"claim"),false);
 const ctx=await browser.newContext({viewport:{width:1440,height:900}});
 await ctx.addCookies([{name:"folio_staff",value:tokens.paper,url:url+"/work"}]);const staff=await ctx.newPage();
 await staff.goto(url+"/work");await staff.getByRole("link",{name:"Packages and support"}).click();
 await staff.waitForURL("**/work/parcels");await staff.locator("section.packagecard").first().waitFor();
 assert.equal(await staff.locator("section.packagecard").count(),1);
 await staff.getByRole("button",{name:"Assign case to me"}).click();
 await staff.getByText("Support case · Investigating").waitFor();
 await staff.getByRole("button",{name:"Mark case reviewed"}).click();await staff.getByText("Support case · Reviewed").waitFor();
 await staff.locator("summary").filter({hasText:"Tracking history"}).click();
 await staff.screenshot({path:dir+"/seller-package-1440.png",fullPage:true});
 await buyer.reload();await buyer.getByText("Support case · Reviewed").waitFor();
 await buyer.getByRole("heading",{name:"Delayed"}).waitFor();
 for(const p of [buyer,staff])assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.equal(await staff.locator("section.packagecard").filter({hasText:"Folio Supply"}).count(),0);
 console.log("Three seller packages, historical purchase, late and duplicate pickup, stale delay, unavailable feed, isolated seller support and buyer refresh passed.");
}finally{await browser.close();await pool.end();}
