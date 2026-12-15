import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { pool, requireDemo } from "../lib/db.mjs";
import { issueCode, redeem } from "../lib/work.mjs";
import { liveOffers, editLive } from "../lib/market.mjs";
requireDemo();
if (process.env.DISPOSABLE_CHECKOUT_DB !== "yes")
  throw Error("Use a disposable database.");
const url = process.env.TEST_URL || "http://127.0.0.1:3000",
  dir = process.env.SCREENSHOT_DIR || ".local/live";
mkdirSync(dir, { recursive: true });
const snap = async () =>
  (
    await pool.query(
      "SELECT o.*,st.quantity,st.warehouse_id FROM offer o JOIN stock st ON st.offer_id=o.id ORDER BY o.id,st.warehouse_id",
    )
  ).rows;
const before = await snap(),
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
try {
  const seller = await browser.newPage({
      viewport: { width: 390, height: 844 },
    }),
    buyer = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await seller.goto(url + "/work/sign-in");
  await seller
    .getByLabel("One-time access code")
    .fill(await issueCode("paper-team"));
  await seller.getByRole("button", { name: "Sign in" }).click();
  await seller.waitForURL("**/work");
  await seller.goto(url + "/work/offers");
  const card = seller.locator("section.parcel").filter({ hasText: "Moss" });
  await card.getByLabel("Merchant SKU").fill("A5-M-REVISED");
  await card.getByLabel("Item price (paise)").fill("76825");
  await card.getByLabel("Available units in this warehouse").fill("7");
  const t = await redeem(await issueCode("paper-team"));
  const original = (await liveOffers(t)).find((r) => r.id === "pm");
  await card.getByRole("button").click();
  await seller.getByRole("status").waitFor();
  await seller.screenshot({ path: dir + "/seller-390.png", fullPage: true });
  const current = (await liveOffers(t)).find((r) => r.id === "pm");
  assert.equal(current.sku, "A5-M-REVISED");
  assert.equal(current.units, 7);
  assert.equal(current.price, 76825);
  await assert.rejects(editLive(t, original), /changed/);
  await assert.rejects(
    editLive(await redeem(await issueCode("store-ops")), current),
    /unavailable/,
  );
  await assert.rejects(editLive(t, { ...current, sku: "A5-C" }), /SKU/);
  await buyer.goto(url + "/products/field-notes");
  await buyer.getByRole("radio", { name: /Paper & Pencil/ }).check();
  await buyer.locator(".receipt").getByText("₹807.25").waitFor();
  await buyer.screenshot({ path: dir + "/buyer-1440.png", fullPage: true });
  await buyer.getByRole("button", { name: "Add to cart" }).click();
  await buyer.getByRole("button", { name: "Place test order" }).click();
  await buyer.getByRole("heading", { name: "Order confirmed" }).waitFor();
  await card.getByLabel("Available units in this warehouse").fill("9");
  await card.getByRole("button").click();
  await seller
    .getByRole("alert")
    .filter({ hasText: "inventory changed" })
    .waitFor();
  const after = await snap();
  assert.equal(after.find((r) => r.id === "pm").quantity, 6);
  assert.deepEqual(
    after.filter((r) => r.id !== "pm"),
    before.filter((r) => r.id !== "pm"),
  );
  const audit = await pool.query(
    "SELECT details FROM market_audit WHERE subject='pm' AND action='Published terms edited' ORDER BY id DESC LIMIT 1",
  );
  assert.deepEqual(audit.rows[0].details.after, {
    sku: "A5-M-REVISED",
    price: 76825,
    units: 7,
  });
  console.log(
    "Seller edit, audit, collision, tenant isolation, checkout stock and stale form passed.",
  );
} finally {
  await browser.close();
  await pool.end();
}
