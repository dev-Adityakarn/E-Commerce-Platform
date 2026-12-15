import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { pool, requireDemo } from "../lib/db.mjs";
import { addItem, review, checkout, receipt } from "../lib/checkout.mjs";
requireDemo();
if (process.env.DISPOSABLE_CHECKOUT_DB !== "yes")
  throw Error(
    "Use the disposable checkout run in README; this test spends demo stock.",
  );
const quantity = async (id) =>
  (await pool.query("SELECT quantity FROM stock WHERE offer_id=$1", [id]))
    .rows[0].quantity;
async function make(id) {
  const owner = randomUUID();
  await addItem(owner, id);
  return { owner, ...(await review(owner)) };
}
const submit = (c) => checkout(c.owner, c.id, c.quote);
const a = await make("pc"),
  b = await make("pc");
await pool.query("UPDATE stock SET quantity=1 WHERE offer_id='pc'");
const race = await Promise.allSettled([submit(a), submit(b)]);
assert.equal(race.filter((x) => x.status === "fulfilled").length, 1);
assert.match(
  race.find((x) => x.status === "rejected").reason.message,
  /Stock changed/,
);
assert.equal(await quantity("pc"), 0);
const winner = race[0].status === "fulfilled" ? a : b;
assert.equal(await submit(winner), winner.id);
assert.equal((await receipt(winner.owner, winner.id)).length, 1);
assert.equal((await receipt(randomUUID(), winner.id)).length, 0);
const stale = await make("fc");
await pool.query("UPDATE offer SET price_paise=price_paise+100 WHERE id='fc'");
await assert.rejects(submit(stale), /price changed/);
const fresh = await review(stale.owner);
const previous = await quantity("fc");
await assert.rejects(
  checkout(stale.owner, stale.id, fresh.quote, true),
  /declined/,
);
assert.equal(await quantity("fc"), previous);
assert.equal((await receipt(stale.owner, stale.id)).length, 0);
const shot = process.env.SCREENSHOT_DIR || ".local/checkout-captures";
mkdirSync(shot, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const url = process.env.TEST_URL || "http://127.0.0.1:3000";
  await page.goto(url);
  await page
    .getByRole("link", { name: "Fieldwork Notebook", exact: true })
    .click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await page.getByRole("heading", { name: "Your cart", exact: true }).waitFor();
  await page.getByRole("link", { name: /Continue shopping/ }).click();
  await page.getByRole("radio", { name: /Paper & Pencil/ }).check();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await page.getByText("₹1,687.50", { exact: true }).waitFor();
  await page.reload();
  await page.getByText("₹1,687.50", { exact: true }).waitFor();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({
      path: shot + "/cart-" + width + ".png",
      fullPage: true,
    });
  }
  await page.getByRole("combobox").selectOption("decline");
  await page.getByRole("button", { name: "Place test order" }).click();
  await page.getByRole("alert").filter({ hasText: "declined" }).waitFor();
  await page.getByRole("combobox").selectOption("success");
  await page.getByRole("button", { name: "Place test order" }).click();
  await page.getByRole("heading", { name: "Order confirmed" }).waitFor();
  assert.equal(await page.locator(".parcel").count(), 2);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({
      path: shot + "/confirmation-" + width + ".png",
      fullPage: true,
    });
  }
  const other = await browser.newContext();
  const tab = await other.newPage();
  assert.equal((await tab.goto(page.url())).status(), 404);
  console.log(
    "Concurrent last unit, replay, stale quote, rollback, mixed checkout, receipt isolation and four captures passed.",
  );
} finally {
  await browser.close();
  await pool.end();
}
