import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdirSync} from "node:fs";
import {chromium} from "playwright-core";
import {pool,requireDemo} from "../lib/db.mjs";
import {recordScan,buyerPackages} from "../lib/parcels.mjs";
import {issueCode,redeem} from "../lib/work.mjs";
import {pickup,readEvidence,sampleEvidence} from "../lib/pickups.mjs";
import {approveFixtureSellers} from "./provider-fixtures.mjs";
import {simulatePayout} from "../lib/purchase-finance.mjs";
import {operationsDesk,decide} from "../lib/operations.mjs";
import {supportDesk,openTicket,updateTicket,routeAged} from "../lib/support.mjs";

import {returnAction} from "../lib/returns.mjs";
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
 const groups=await buyerPackages(owner,order),paper=groups.find(p=>p.seller_id==="paper"),folio=groups.find(p=>p.seller_id==="folio");
 const line=paper.items[0].line;
 for(const [parcel,kind] of [[paper.id,"Delivered"],[folio.id,"Delayed"]])await recordScan({event_id:randomUUID(),suborder_id:parcel,kind,occurred_at:new Date().toISOString()});
 const login=async id=>redeem(await issueCode(id)),merchant=await login("paper-team"),ops=await login("store-ops"),platform=await login("returns-support");
 const unit={order,owner,token:merchant,parcel:paper.id,line,ordinal:1,slot:"morning",evidence:null};
 await pickup({...unit,revision:0,action:"Booked",evidence:{mime:"text/plain",bytes:Buffer.from(sampleEvidence)}});await pickup({...unit,revision:1,action:"Collected"});
 for(const action of ["receive","quarantine","initiate","refund"])await returnAction(merchant,line,action,{ordinal:1,warehouse:"p-del"});
 const balances=async()=>(await pool.query("SELECT * FROM fixture_journal WHERE sale_id=$1 ORDER BY event_key,seller_id",[order])).rows;
 await approveFixtureSellers();await simulatePayout(order,"paper");
 const finance=await login("settlement-desk");const signal=(await operationsDesk(finance)).signals.find(s=>s.seller_id==="paper"&&s.result==="Missing report");
 await decide(finance,signal.id,"claim","Checking the simulator confirmation.");
 const before=await balances(),evidence=(await pool.query("SELECT id FROM pickup_evidence")).rows[0].id;
 await buyer.getByRole("link",{name:"Get help with this order"}).click();
 async function open(packageName,subject,note){
  const card=buyer.locator("section.parcel").filter({hasText:packageName}).filter({has:buyer.locator("summary").filter({hasText:subject})});
  const details=card.locator("details").filter({has:buyer.locator("summary").filter({hasText:subject})}).first();
  await details.locator("summary").press("Enter");await details.getByRole("textbox").fill(note);await details.getByRole("button",{name:"Request help"}).press("Enter");
  await buyer.getByText(note,{exact:true}).first().waitFor();
 }
 await open("Folio Supply","Package help","Please check the delayed demo parcel.");
 await open("Paper & Pencil","Unit 1 help","Please explain the credit on my returned notebook.");
 const read=async token=>supportDesk({token,order:null,owner:null}),pt=(await read(merchant)).rows[0],ft=(await read(ops)).rows[0];
 assert.equal((await read(merchant)).rows.length,1);assert.equal((await read(ops)).rows.length,1);assert.ok(pt.credit);assert.equal(pt.finance_history[0].finding,"Missing report");assert.equal(ft.finance_history,null);
 assert.equal(await readEvidence(evidence,null,ops),undefined);assert.equal(await readEvidence(evidence,null,platform),undefined);
 assert.equal((await read(platform)).rows.length,0);
 await assert.rejects(openTicket(randomUUID(),order,paper.id,line,1,"wrong buyer"),/unavailable/);
 await assert.rejects(openTicket(owner,order,folio.id,line,1,"wrong package"),/unavailable/);
 const followup={id:ft.id,owner,revision:1,action:"Message",message:"The demo parcel still has no pickup update."};
 assert.ok(await updateTicket(followup));assert.equal(await updateTicket(followup),false);
 const act=(id,token,revision,action,message)=>updateTicket({id,token,revision,action,message});
 await assert.rejects(act(pt.id,ops,1,"Claim","Foreign seller"),/unavailable/);
 await pool.query("INSERT INTO staff_account(id,role,seller_id) VALUES('paper-peer','seller','paper')");const peer=await login("paper-peer");
 const claims=await Promise.allSettled([merchant,peer].map(t=>act(pt.id,t,1,"Claim","Investigate credit")));
 assert.equal(claims.filter(r=>r.status==="fulfilled").length,1);const winner=claims[0].status==="fulfilled"?merchant:peer;
 assert.equal(await act(pt.id,winner,1,"Claim","Investigate credit"),false);
 await act(pt.id,winner,2,"Handoff","Platform review requested for the issued credit.");
 assert.equal((await read(platform)).rows.length,1);
 const ctx=await browser.newContext({viewport:{width:1440,height:900}});await ctx.addCookies([{name:"folio_staff",value:platform,url:url+"/work"}]);const staff=await ctx.newPage();
 await staff.goto(url+"/work/support");await staff.getByLabel("Message or decision reason").fill("Checking the existing sample credit.");await staff.getByRole("button",{name:"Assign to me"}).press("Enter");await staff.getByText("Checking the existing sample credit.",{exact:true}).first().waitFor();
 assert.equal((await staff.request.get(url+"/evidence/"+evidence)).status(),200);
 await staff.getByLabel("Message or decision reason").fill("Credit confirmed. No additional refund is due.");await staff.getByRole("button",{name:"Resolve case"}).press("Enter");await staff.getByText("Conversation complete.").waitFor();
 assert.equal(await routeAged(platform,new Date(ft.created_at.getTime()+86400000-1)),0);
 assert.equal(await routeAged(platform,new Date(ft.created_at.getTime()+86400000)),1);
 assert.equal(await routeAged(platform,new Date(ft.created_at.getTime()+86400001)),0);
 await assert.rejects(act(pt.id,platform,5,"Message","Reopen"),/closed/);
 await staff.reload();await buyer.reload();await buyer.getByText("Credit confirmed. No additional refund is due.",{exact:true}).first().waitFor();
 await buyer.screenshot({path:dir+"/buyer-support-390.png",fullPage:true});await staff.screenshot({path:dir+"/platform-review-1440.png",fullPage:true});
 assert.deepEqual(await balances(),before);assert.equal((await pool.query("SELECT count(*)::int n FROM credit_document WHERE sale_id=$1",[order])).rows[0].n,1);
 for(const p of [buyer,staff])assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log("Mixed-seller delivery/return tickets, scoped credit and evidence, competing assignments, handoff, conversation, 24-hour escalation boundary, closure and unchanged refund ledger passed.");
}finally{await browser.close();await pool.end();}
