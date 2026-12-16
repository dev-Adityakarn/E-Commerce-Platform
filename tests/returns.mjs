import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdirSync} from "node:fs";
import {chromium} from "playwright-core";
import {pool,requireDemo} from "../lib/db.mjs";
import {issueCode,redeem} from "../lib/work.mjs";
import {cancelUnit} from "../lib/cancellations.mjs";
import {buyerReturns,returnDesk,returnAction} from "../lib/returns.mjs";
import {balances,refundOne} from "../lib/purchase-finance.mjs";
requireDemo();
if(process.env.DISPOSABLE_CHECKOUT_DB!=="yes")throw Error("Use a fresh disposable database");
const url=process.env.TEST_URL,dir=process.env.SCREENSHOT_DIR||".local/returns";mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium"});
async function staff(login,width){
 const token=await redeem(await issueCode(login)),ctx=await browser.newContext({viewport:{width,height:900}});
 await ctx.addCookies([{name:"folio_staff",value:token,url:url+"/work"}]);const page=await ctx.newPage();
 await page.goto(url+"/work/returns");return {token,page};
}
try{
 const buyer=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
 await pool.query("UPDATE stock SET quantity=5 WHERE offer_id='bm'");
 await pool.query("INSERT INTO warehouse VALUES('paper-returns','paper')");
 for(const name of ["Folio Supply","Paper & Pencil","Paper & Pencil","Bindery House"]){
  await buyer.goto(url+"/products/field-notes");await buyer.getByRole("radio",{name:new RegExp(name)}).check();
  await buyer.getByRole("button",{name:"Add to cart"}).click();await buyer.waitForURL("**/cart");
 }
 await buyer.getByRole("button",{name:"Place test order"}).click();await buyer.waitForURL("**/orders/*");
 const order=buyer.url().split("/").at(-1);
 await pool.query("UPDATE seller_order SET stage='Delivered' WHERE purchase_id=$1",[order]);
 const {rows:[b]}=await pool.query("SELECT owner_hash FROM basket WHERE id=$1",[order]);
 const purchased=await buyerReturns(b.owner_hash,order),id=purchased.find(r=>r.units===2).id;
 const stock=async()=>(await pool.query("SELECT * FROM stock ORDER BY offer_id,warehouse_id")).rows;
 const before=await stock(),ledgerBefore=await balances(order);
 const seller=await staff("paper-team",1440),support=await staff("returns-support",1440),outsider=await staff("bind-team",390);
 assert.equal((await returnDesk(outsider.token)).rows.some(r=>r.id===id),false);
 assert.equal((await buyerReturns(randomUUID(),order)).length,0);
 assert.deepEqual((await returnDesk(support.token)).rows,[]);
 const run=(action,n,token=seller.token,warehouse="paper-returns")=>returnAction(token,id,action,{warehouse,ordinal:n});
 const unit=(page,n)=>page.getByRole("region",{name:"Unit "+n,exact:true});
 await assert.rejects(run("receive",1,outsider.token),/Unavailable/);
 await assert.rejects(run("receive",1,seller.token,"f-blr"),/Warehouse/);
 await assert.rejects(run("receive",3),/Unknown purchased unit/);
 // Even a balanced journal posting cannot exceed this invoice unit by one paisa.
 const client=await pool.connect(),key="refund:"+id+":0";
 try{
  await client.query("BEGIN");
  await client.query("INSERT INTO fixture_event(sale_id,event_key,version,kind,seller_id,line_id,units) SELECT $1,$2,max(version)+1,'refund','paper',$3,1 FROM fixture_event WHERE sale_id=$1",[order,key,id]);
  await assert.rejects(client.query("INSERT INTO fixture_journal(sale_id,event_key,seller_id,cash,own_revenue,commission,payable) VALUES($1,$2,'paper',-83851,0,0,83851)",[order,key]),e=>e.code==="23503"&&e.constraint.includes("ordinal_amount"));
 }finally{await client.query("ROLLBACK");client.release();}
 // Receive the second unit first; its refund identity must survive reversed settlement order.
 await unit(seller.page,2).getByRole("combobox").selectOption("paper-returns");
 await seller.page.getByRole("button",{name:"Receive unit 2"}).press("Enter");
 await unit(seller.page,2).getByText("Awaiting inspection",{exact:true}).waitFor();
 await assert.rejects(cancelUnit(b.owner_hash,order,(await buyerReturns(b.owner_hash,order)).find(r=>r.id===id).allocations[1].parcel,id,2),/Return already received/);
 assert.equal(await run("receive",2),false);assert.deepEqual(await stock(),before);
 await seller.page.getByRole("button",{name:"Quarantine unit 2"}).click();
 await unit(seller.page,2).getByText("Quarantined",{exact:true}).waitFor();
 assert.deepEqual(await stock(),before);await assert.rejects(run("restock",2),/already recorded/);
 await assert.rejects(run("initiate",1),/Receive the item first/);
 assert.deepEqual((await Promise.all([run("initiate",2),run("initiate",2)])).sort(),[false,true]);
 await support.page.reload();await support.page.getByRole("button",{name:"Take over unit 2"}).press("Enter");
 await support.page.getByRole("button",{name:"Refund unit 2"}).waitFor();
 await assert.rejects(run("refund",2),/another handler/);
 await assert.rejects(refundOne(b.owner_hash,order,id,0),/handler owns/);
 await Promise.all([support.page.getByRole("button",{name:"Refund unit 2"}).press("Enter"),run("refund",2,support.token)]);
 await unit(support.page,2).getByText("Refunded",{exact:true}).waitFor();
 await buyer.getByRole("link",{name:"Returns and refunds"}).click();
 const item=buyer.locator("section.parcel").first();
 await unit(item,2).getByText("Refunded",{exact:true}).waitFor();
 await unit(item,1).getByText("Not received",{exact:true}).waitFor();
 await buyer.screenshot({path:dir+"/staggered-buyer-390.png",fullPage:true});
 await seller.page.reload();await unit(seller.page,1).getByRole("combobox").selectOption("paper-returns");
 await seller.page.getByRole("button",{name:"Receive unit 1"}).click();
 await seller.page.getByRole("button",{name:"Restock unit 1"}).click();
 await unit(seller.page,1).getByText("Restocked",{exact:true}).waitFor();
 assert.equal(await run("restock",1),false);
 const after=await stock();assert.deepEqual(after.filter(r=>r.warehouse_id!=="paper-returns"),before);
 assert.equal(after.find(r=>r.warehouse_id==="paper-returns").quantity,1);
 await seller.page.getByRole("button",{name:"Initiate refund for unit 1"}).click();
 await seller.page.getByRole("button",{name:"Refund unit 1"}).waitFor();
 await seller.page.screenshot({path:dir+"/independent-remedies-1440.png",fullPage:true});
 await seller.page.getByRole("button",{name:"Refund unit 1"}).press("Enter");
 await unit(seller.page,1).getByText("Refunded",{exact:true}).waitFor();
 assert.equal(await run("refund",1),false);assert.equal(await run("refund",2,support.token),false);
 await assert.rejects(run("initiate",3),/Unknown purchased unit/);
 await assert.rejects(refundOne(b.owner_hash,order,id,2),/quantity changed/);
 const credits=(await pool.query("SELECT r.ordinal,r.amount,c.event_key FROM unit_redemption r JOIN credit_document c ON c.id=r.credit_id WHERE r.line_id=$1 ORDER BY ordinal",[id])).rows;
 assert.deepEqual(credits,[{ordinal:1,amount:"83850",event_key:"refund:"+id+":1"},{ordinal:2,amount:"83850",event_key:"refund:"+id+":0"}]);
 const {rows:[net]}=await pool.query("SELECT sum(cash) cash,sum(cash+commission+payable+disbursed+own_revenue+recovery+clearing) residual FROM fixture_journal WHERE sale_id=$1 AND cash<0",[order]);
 assert.deepEqual(net,{cash:"-167700",residual:"0"});
 assert.deepEqual((await balances(order)).filter(r=>r.seller_id!=="paper"),ledgerBefore.filter(r=>r.seller_id!=="paper"));
 await buyer.reload();assert.equal(await item.getByText("Refunded",{exact:true}).count(),2);
 for(const page of [buyer,seller.page,support.page])assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log("Reverse-order receipt/refund, immutable unit amounts, concurrent claims and settlement, quarantine, quantity cap, scopes and balanced ₹1,677 refund passed.");
}finally{await browser.close();await pool.end();}
