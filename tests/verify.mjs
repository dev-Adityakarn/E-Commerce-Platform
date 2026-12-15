import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { pool, requireDemo } from "../lib/db.mjs";
requireDemo();
const snapshot = async () =>
  (
    await pool.query(
      "SELECT o.*,s.warehouse_id,s.quantity FROM offer o JOIN stock s ON o.id=s.offer_id ORDER BY o.id,s.warehouse_id",
    )
  ).rows;
const before = await snapshot();
const original = before.find((o) => o.id === "pm");
const update = (price, stock) =>
  execFileSync(process.execPath, [
    "scripts/update.mjs",
    String(price),
    String(stock),
  ]);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const url = process.env.TEST_URL || "http://127.0.0.1:3000";
const shot = process.env.SCREENSHOT_DIR || ".local/screens";
mkdirSync(shot, { recursive: true });
try {
  for (const [sql, code] of [
    ["UPDATE stock SET quantity=-1 WHERE offer_id='pm'", "23514"],
    ["UPDATE offer SET price_paise=0 WHERE id='pm'", "23514"],
    ["UPDATE stock SET warehouse_id='f-blr' WHERE offer_id='pm'", "23503"],
    ["UPDATE seller SET kind='first_party' WHERE id='paper'", "23505"],
  ]) {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await assert.rejects(c.query(sql), (e) => e.code === code);
    } finally {
      await c.query("ROLLBACK");
      c.release();
    }
  }
  for (const width of [360, 390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: width === 1440 ? 1000 : 844 },
      hasTouch: width < 400,
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url);
    await page
      .getByRole("link", { name: "Fieldwork Notebook", exact: true })
      .click();
    await page.getByRole("heading", { name: "Fieldwork Notebook", level: 1 }).waitFor();
    await page.waitForURL("**/products/field-notes");
    assert.equal(new URL(page.url()).pathname, "/products/field-notes");
    const seller = page.getByRole("radio", { name: /Paper & Pencil/ });
    if (width < 400) await seller.locator("..").tap();
    else {
      await page.getByRole("radio", { name: /Folio Supply/ }).focus();
      await page.keyboard.press("ArrowDown");
    }
    assert(await seller.isChecked());
    const detail = page.locator(".receipt");
    assert.match(await detail.innerText(), /₹838\.50/);
    assert.match(await detail.innerText(), /4 in stock/);
    assert.match(await detail.innerText(), /4–6 business days/);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({
      path: shot + "/" + width + ".png",
      fullPage: true,
    });
    await page.getByRole("radio", { name: /Bindery House/ }).check();
    assert.match(
      await detail.innerText(),
      /Sold out[\s\S]*Delivery unavailable/,
    );
    await page.getByRole("radio", { name: "Clay" }).locator("..").click();
    assert.equal(await page.locator("input[name=seller]").count(), 2);
    assert.match(await detail.innerText(), /5 in stock/);
    if (width === 1440) {
      await page.getByRole("radio", { name: "Moss" }).locator("..").click();
      const peers = await page
        .locator(".row")
        .filter({ hasNotText: "Paper & Pencil" })
        .allTextContents();
      update(76825, 7);
      await page.reload();
      await seller.check();
      assert.match(await detail.innerText(), /₹807\.25/);
      assert.match(await detail.innerText(), /7 in stock/);
      assert.deepEqual(
        await page
          .locator(".row")
          .filter({ hasNotText: "Paper & Pencil" })
          .allTextContents(),
        peers,
      );
      assert.deepEqual(
        (await snapshot()).filter((o) => o.id !== "pm"),
        before.filter((o) => o.id !== "pm"),
      );
    }
    assert.deepEqual(errors, []);
    await context.close();
    console.log(width + "px passed");
  }
} finally {
  try {
    update(original.price_paise, original.quantity);
    assert.deepEqual(await snapshot(), before);
  } finally {
    await browser.close();
    await pool.end();
  }
}
