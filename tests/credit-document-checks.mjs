import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {pool} from "../lib/db.mjs";
import {checkout,review,addItem} from "../lib/checkout.mjs";
import {issueCode,redeem} from "../lib/work.mjs";

export async function verifyCredits(browser,page,order,owner,dir) {
 const url=process.env.TEST_URL;
 const {rows:notes}=await pool.query("SELECT c.*,d.number AS invoice_no,d.logo_png FROM credit_document c JOIN invoice_document d USING(suborder_id) WHERE c.sale_id=$1",[order]);
 assert.equal(notes.length,1);
 const note=notes[0];
 assert.equal(note.seller_id,"paper");
 assert.equal(Number(note.total_paise),83050);
 const {rows:[brand]}=await pool.query("SELECT name,png FROM seller JOIN seller_artwork ON seller_id=id WHERE id='paper'");
 const outsider=await browser.newPage();
 async function download(link,name){
   const pending=page.waitForEvent("download");await link.press("Enter");
   const file=dir+"/"+name+".pdf";await (await pending).saveAs(file);
   return execFileSync("pdftotext",["-layout",file,"-"],{encoding:"utf8"});
 }
 try {
   await pool.query("DELETE FROM seller_artwork WHERE seller_id='paper'");
   await pool.query("UPDATE seller SET name='Juniper Stationery' WHERE id='paper'");
   await pool.query("SELECT issue_demo_invoices($1)",[order]);
   await page.reload();
   const credit=page.getByRole("link",{name:/Download sample credit note/});
   const group=page.locator("section.parcel").filter({has:credit});
   assert.equal(await page.locator("section.parcel").filter({hasText:"Folio Supply"}).getByRole("link",{name:/credit note/}).count(),0);
   const creditUrl=url+await credit.getAttribute("href");
   await outsider.goto(url+"/products/field-notes");
   await outsider.getByRole("button",{name:"Add to cart"}).click();
   await outsider.waitForURL("**/cart");
   assert.equal((await outsider.request.get(creditUrl)).status(),404);
   const staff=await browser.newContext();
   await staff.addCookies([{name:"folio_staff",value:await redeem(await issueCode("bind-team")),url}]);
   assert.equal((await staff.request.get(creditUrl)).status(),404);
   await staff.close();
   const text=await download(credit,"sample-credit-note");
   for(const expected of ["CN-"+note.number,"Original invoice DEMO-"+note.invoice_no,brand.name,"₹830.50"])assert.ok(text.includes(expected),expected);
   assert.ok(!text.includes("Folio Supply"));
   const original=readFileSync(dir+"/sample-credit-note.pdf");
   assert.deepEqual(await (await page.request.get(creditUrl)).body(),original);
   await group.locator("summary").click();
   const old=await download(group.getByRole("link",{name:"Download sample invoice PDF"}),"original-seller-invoice");
   assert.ok(old.includes(brand.name));
   for(const width of [390,1440]){
     await page.setViewportSize({width,height:width===390?844:900});
     await credit.focus();await credit.evaluate(el=>el.scrollIntoView({block:"center"}));
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
     await page.screenshot({path:dir+"/credit-receipt-"+width+".png"});
   }
   await pool.query("INSERT INTO seller_artwork SELECT 'paper',png FROM seller_artwork WHERE seller_id='folio'");
   await addItem(owner,"pm");const cart=await review(owner);
   await checkout(owner,cart.id,cart.quote);
   await page.goto(url+"/orders/"+cart.id);await page.locator(".parcel summary").click();
   const updated=await download(page.getByRole("link",{name:"Download sample invoice PDF"}),"rebranded-seller-invoice");
   assert.ok(updated.includes("Juniper Stationery"));
   for(const name of ["sample-credit-note","original-seller-invoice","rebranded-seller-invoice"])
     execFileSync("pdfimages",["-png",dir+"/"+name+".pdf",dir+"/"+name]);
   const raster=name=>readFileSync(dir+"/"+name+"-000.png");
   assert.deepEqual(raster("sample-credit-note"),raster("original-seller-invoice"));
   assert.notDeepEqual(raster("original-seller-invoice"),raster("rebranded-seller-invoice"));
   console.log("One settled CN, seller/buyer isolation, replay, retired original and replacement PDF logos verified.");
 } finally {
   await pool.query("UPDATE seller SET name=$1 WHERE id='paper'",[brand.name]);
   await pool.query("INSERT INTO seller_artwork VALUES('paper',$1) ON CONFLICT(seller_id) DO UPDATE SET png=excluded.png",[brand.png]);
   await outsider.close();
 }
}
