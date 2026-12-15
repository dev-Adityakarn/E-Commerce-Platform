import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
import {chromium} from "playwright-core";
import {pool,requireDemo} from "../lib/db.mjs";
requireDemo();
if(process.env.DISPOSABLE_CHECKOUT_DB!=="yes") throw Error("Disposable database required");
const url=process.env.TEST_URL, origin=process.env.STOREFRONT_ORIGIN;
if(!url || !origin) throw Error("Set TEST_URL and STOREFRONT_ORIGIN");
const dir=process.env.SCREENSHOT_DIR || ".local/seo";
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});
try {
  const p=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}});
  async function check(path,canonical,title) {
    assert.equal((await p.goto(url+path)).status(),200);
    assert.equal(await p.locator('link[rel=canonical]').getAttribute("href"),origin+canonical);
    assert.equal(await p.locator("h1").innerText(),title);
  }
  const path="/products/field-notes";
  await check(path+"?utm_campaign=demo&variant=clay",path,"Fieldwork Notebook");
  assert.ok(await p.getByRole("radio",{name:"Clay",exact:true}).isChecked());
  async function offers() {
    const data=JSON.parse(await p.locator('script[type="application/ld+json"]').textContent());
    assert.equal(data.url,origin+path);
    const rows=p.locator(".comparison .row");
    assert.equal(data.offers.length,await rows.count());
    for(const [i,o] of data.offers.entries()) {
      const text=await rows.nth(i).innerText();
      assert.ok(text.includes(o.seller.name) && text.includes(o.price));
      assert.equal(o.priceCurrency,"INR");
      assert.equal(o.availability.endsWith("OutOfStock"),/sold out/i.test(text));
    }
    assert.ok(!data.aggregateRating);
  }
  await offers();
  await p.screenshot({path:dir+"/variant-html-390.png",fullPage:true});
  await p.setViewportSize({width:1440,height:900});
  await check(path,path,"Fieldwork Notebook");
  await offers();
  await p.screenshot({path:dir+"/offers-html-1440.png",fullPage:true});
  const category="/categories/14141414-0000-4000-8000-000000000001";
  await check(category+"?utm_source=demo",category,"Drinkware");
  await check("/products/tara-flask?variant=tara-large","/products/tara-flask","Tara steel bottle");
  assert.equal(await p.locator("article.parcel").count(),1);
  assert.ok((await p.locator("article.parcel").innerText()).toLowerCase().includes("1000 ml"));
  for(const route of ["/?q=bottle","/?colour=Black","/cart","/work/sign-in"]) {
    await p.goto(url+route);
    assert.match(await p.locator('meta[name=robots]').first().getAttribute("content"),/noindex/);
  }
  const {rows:[alias]}=await pool.query("SELECT source,target FROM product_redirect ORDER BY source LIMIT 1");
  assert.ok(alias,"Run test:versions to create a moderator-approved alias");
  const res=await fetch(url+"/products/"+alias.source,{redirect:"manual"});
  assert.equal(res.status,308);
  assert.equal(new URL(res.headers.get("location"),url).pathname,"/products/"+alias.target);
  const {rows:[pair]}=await pool.query("SELECT a.id source,b.id target FROM variant a JOIN variant b ON a.colour=b.colour AND a.capacity_ml IS NOT DISTINCT FROM b.capacity_ml WHERE a.product_id=$1 AND b.product_id=$2",[alias.source,alias.target]);
  const redirect=await fetch(url+"/products/"+alias.source+"?utm_source=demo&variant="+encodeURIComponent(pair.source),{redirect:"manual"});
  assert.equal(redirect.status,308);
  assert.equal(new URL(redirect.headers.get("location"),url).searchParams.get("variant"),pair.target);
  assert.ok((await (await fetch(url+"/robots.txt")).text()).includes(origin+"/sitemap.xml"));
  const sitemap=await (await fetch(url+"/sitemap.xml")).text();
  assert.ok(sitemap.includes(origin+category) && sitemap.includes(origin+"/products/"+alias.target));
  assert.ok(!sitemap.includes("/products/"+alias.source+"<") && !/\/work\/|\/cart<|\?variant=/.test(sitemap));
  await pool.query("INSERT INTO product VALUES ('retired-seo-demo','Retired notebook','Withdrawn demo listing') ON CONFLICT DO NOTHING");
  await pool.query("INSERT INTO variant VALUES ('retired-seo-variant','retired-seo-demo','Blue',null) ON CONFLICT DO NOTHING");
  await pool.query("INSERT INTO notebook_attributes VALUES ('retired-seo-demo','A5',96) ON CONFLICT DO NOTHING");
  await pool.query("INSERT INTO offer VALUES ('retired-seo-offer','retired-seo-variant','folio','SEO-RETIRE','new',50000,0,2,4)");
  try {
    await check("/products/retired-seo-demo","/products/retired-seo-demo","Retired notebook");
    assert.ok((await (await fetch(url+"/sitemap.xml")).text()).includes("retired-seo-demo"));
  } finally {await pool.query("DELETE FROM offer WHERE id='retired-seo-offer'");}
  assert.equal((await p.goto(url+"/products/retired-seo-demo")).status(),404);
  assert.ok(!(await (await fetch(url+"/sitemap.xml")).text()).includes("retired-seo-demo"));
  assert.ok(!sitemap.includes("retired-seo-demo"));
  const interactive=await browser.newPage();
  await interactive.goto(url+path);
  await interactive.getByRole("radio",{name:"Clay",exact:true}).check();
  await interactive.reload();
  assert.ok(await interactive.getByRole("radio",{name:"Clay",exact:true}).isChecked());
  console.log("Initial HTML, tracking, variant reload, prices, stock, seller, sitemap, robots, alias and withdrawn product passed.");
} finally {await browser.close();await pool.end();}
