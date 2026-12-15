import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { pool, requireDemo } from "../lib/db.mjs";
import { transaction } from "../lib/checkout.mjs";
import { issueCode, redeem } from "../lib/work.mjs";
import { liveOffers } from "../lib/market.mjs";

requireDemo();
if (process.env.DISPOSABLE_CHECKOUT_DB !== "yes") throw Error("Use a disposable database.");
const suffix = randomUUID().slice(0,8);
const model = "NS-" + suffix;
const item = "nadi-" + suffix, cover = "sleeve-" + suffix;
const privateSku = "internal-" + suffix;
await transaction(async c => {
  const {rows:[category]} = await c.query("INSERT INTO market_category(name,required_keys) VALUES($1,'{}') RETURNING id",["Audio " + suffix]);
  for (const [id,name,description] of [
    [item,"Nadi Studio headphones","हेडफोन · sangeet ke liye · musical listening"],
    [cover,"Accessory sleeve","Protective cover for " + model + " and product " + item]
  ]) {
    await c.query("INSERT INTO product VALUES($1,$2,$3)",[id,name,description]);
    await c.query("INSERT INTO market_definition(product_id,category_id,attrs) VALUES($1,$2,'{}')",[id,category.id]);
  }
  await c.query("INSERT INTO product_identity VALUES($1,'Nadi',$2,1)",[item,model]);
  for (const [product,colour] of [[item,"Red"],[item,"Black"],[cover,"Grey"]])
    await c.query("INSERT INTO variant VALUES($1,$2,$3)",[product+colour,product,colour]);
  for (const [variant, seller, sku, price, shipping, qty, wh] of [
    [item+"Black","paper",privateSku,98000,4000,2,"p-del"],
    [item+"Black","bind","sold-"+suffix,50000,0,0,"b-pnq"],
    [item+"Red","paper","red-"+suffix,60000,0,4,"p-del"],
    [cover+"Grey","bind","cover-"+suffix,20000,0,2,"b-pnq"]
  ]) {
    const id = randomUUID();
    await c.query("INSERT INTO offer VALUES($1,$2,$3,$4,'new',$5,$6,2,4)",[id,variant,seller,sku,price,shipping]);
    await c.query("INSERT INTO stock VALUES($1,$2,$3,$4)",[id,wh,seller,qty]);
  }
});
const url = process.env.TEST_URL || "http://127.0.0.1:3000";
const dir = process.env.SCREENSHOT_DIR || ".local/discovery";
mkdirSync(dir,{recursive:true});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || "/usr/bin/chromium",args:["--no-sandbox"]});
try {
  const page = await browser.newPage({viewport:{width:1440,height:900}});
  const run = async (q,colour="",budget="") => {
    await page.goto(url + "/?" + new URLSearchParams({q,colour,budget}));
    return page.locator(".shelf h2 a").evaluateAll(a => a.map(el => el.getAttribute("href")));
  };
  for (const q of [model,item]) assert.deepEqual(await run(q),[item,cover].map(id=>"/products/"+id));
  await page.screenshot({path:dir+"/search-rank-1440.png",fullPage:true});
  for (const q of ["हेडफोन","sangeet ke liye"]) assert.ok((await run(q)).includes("/products/"+item));
  assert.deepEqual(await run(privateSku),[]);
  await page.getByRole("status").filter({hasText:"No products match"}).waitFor();
  const as = async id => redeem(await issueCode(id));
  assert.equal((await liveOffers(await as("paper-team"),privateSku)).length,1);
  assert.equal((await liveOffers(await as("bind-team"),privateSku)).length,0);
  for (const [account, expected] of [["paper-team", 1], ["bind-team", 0]]) {
    const staff = await browser.newPage();
    await staff.goto(url + "/work/sign-in");
    await staff.getByLabel("One-time access code").fill(await issueCode(account));
    await staff.getByRole("button", {name:"Sign in"}).click();
    await staff.waitForURL(/\/work(\/catalog)?$/);
    await staff.goto(url + "/work/offers");
    await staff.getByLabel("Find by exact merchant SKU").fill(privateSku);
    await staff.getByRole("button", {name:"Find offer"}).click();
    await staff.waitForURL("**/work/offers?sku=*");
    assert.equal(await staff.locator("section.parcel").count(), expected);
    await staff.close();
  }
  await page.setViewportSize({width:390,height:844});
  await run(item,"Black","1020");
  await page.getByText("From ₹1,020.00 delivered").waitFor();
  await page.getByLabel("Max delivered price").fill("1000");
  await page.getByRole("button",{name:"Search",exact:true}).press("Enter");
  await page.getByRole("status").filter({hasText:"no in-stock offer"}).waitFor();
  assert.equal(await page.locator(".shelf article").count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:dir+"/search-eligibility-390.png",fullPage:true});
  if (process.env.FAILURE_TEST_URL) {
    await page.goto(process.env.FAILURE_TEST_URL);
    await page.getByRole("alert").filter({hasText:"Catalog lookup failed"}).waitFor();
  }
  console.log("Model and product ID ranking, bilingual text, private SKU isolation, offer-level stock and delivered budget passed.");
} finally {
  await browser.close();
  await pool.end();
}
