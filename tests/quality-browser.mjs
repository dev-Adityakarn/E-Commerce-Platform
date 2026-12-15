import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {mkdirSync} from "node:fs";
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});
try {
 const dir=process.env.SCREENSHOT_DIR||".local/quality";mkdirSync(dir,{recursive:true});
 const page=await browser.newPage();
 for(const [width,q,name] of [[390,"clothbound notepad","Fieldwork Notebook"],[1440,"cold botal","Tara steel bottle"]]){
   await page.setViewportSize({width,height:900});
   await page.goto(process.env.TEST_URL);
   await page.getByLabel("Search catalog").fill(q);
   await page.getByRole("button",{name:"Search",exact:true}).press("Enter");
   await page.getByRole("link",{name,exact:true}).waitFor();
   if(width===1440) await page.getByText(/language review pending/).waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.screenshot({path:dir+"/composition-"+width+".png",fullPage:true});
 }
} finally {await browser.close();}
