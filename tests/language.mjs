import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
import {chromium} from "playwright-core";
import {discover} from "../lib/discovery.mjs";
import {pool,requireDemo} from "../lib/db.mjs";
requireDemo();
const judgments = [];
function judge(q,id,colour="",budget="",ml="") {
  judgments.push({q,id,colour,budget,ml});
}
const groups = [
  ["tara-flask", ["TF-50","tara-flask","Tara steel","bottle","flask","water bottle","बोतल","पानी की बोतल","botal","paani ki botal","pani ki botal","botle","bottlle"]],
  ["aangan-light", ["AL-40","aangan-light","Aangan desk","lamp","desk light","reading light","लैंप","पढ़ने की बत्ती","laimp","padhne ki batti","lampp"]],
  ["safar-pack", ["SP-20","safar-pack","Safar daypack","backpack","rucksack","daypack","बैग","पिट्ठू बैग","baig","pitthu bag","backpak"]],
  ["field-notes", ["field-notes","Fieldwork Notebook","notebook","notepad","writing book","कॉपी","नोटबुक","kaapi","notbuk","notebok"]]
];
for (const [id,queries] of groups) for (const q of queries) judge(q,id);
// Judgments are top-one for positives, exact state for negatives. Each filter
// case includes an independently specified expected outcome.
for (const q of ["TF-50","botal","पानी की बोतल","botle","water bottle"]) {
  for (const [colour,budget,ml,expected] of [
    ["Black","750","500","tara-flask"],["Black","749.99","500","ineligible"],
    ["Red","900","1000","tara-flask"],["Red","899.99","1000","ineligible"],
    ["Black","","1000","ineligible"],["Red","","500","ineligible"],
    ["Blue","","","ineligible"],["","","750","ineligible"]
  ]) judge(q,expected,colour,budget,ml);
}
for(const [id,queries,colour,price] of [
  ["aangan-light",["AL-40","reading light","laimp"],"Brass",1200],
  ["safar-pack",["SP-20","rucksack","baig"],"Green",1400]
]) for(const q of queries) {
  judge(q,id,colour,String(price));
  judge(q,"ineligible",colour,String(price-0.01));
}
for(const q of ["PP-TARA-S","BH-SAFAR","TF-51","xxbottlexx","btle","unlisted gadget"]) judge(q,"empty");
try {
  for(const {q,id,colour,budget,ml} of judgments) {
    const r=await discover(q,colour,budget,ml);
    assert.equal(r.products[0]?.id ?? r.state,id,JSON.stringify({q,colour,budget,ml}));
  }
  console.log(judgments.length+" judgments passed; "+new Set(judgments.map(j=>j.q)).size+" distinct query strings.");
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || "/usr/bin/chromium",args:["--no-sandbox"]});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const base=process.env.TEST_URL || "http://127.0.0.1:3000";
    const dir=process.env.SCREENSHOT_DIR || ".local/language";
    mkdirSync(dir,{recursive:true});
    await page.goto(base+"/?q=paani+ki+botal&colour=Black&capacity=1000");
    await page.getByText(/no in-stock offer/).waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:dir+"/capacity-conflict-390.png",fullPage:true});
    await page.getByRole("link",{name:"Remove Colour Black"}).press("Enter");
    await page.getByRole("link",{name:"Tara steel bottle"}).waitFor();
    await page.getByText(/language review pending/).waitFor();
    await page.getByText("From ₹900.00 delivered").waitFor();
    await page.setViewportSize({width:1440,height:900});
    await page.screenshot({path:dir+"/language-result-1440.png",fullPage:true});
  } finally {await browser.close();}
} finally {await pool.end();}
