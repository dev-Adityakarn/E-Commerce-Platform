import {approveFixtureSellers} from "./provider-fixtures.mjs";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { pool, requireDemo } from "../lib/db.mjs";
import {
  balances,
  refundOne,
  simulatePayout,
} from "../lib/purchase-finance.mjs";
import { chromium } from "playwright-core";
requireDemo();
if (process.env.DISPOSABLE_CHECKOUT_DB !== "yes")
  throw Error("Use a fresh disposable database");
await approveFixtureSellers();
const url = process.env.TEST_URL || "http://127.0.0.1:3000";
const dir = process.env.SCREENSHOT_DIR || ".local/finance";
mkdirSync(dir, { recursive: true });
await pool.query(
  "UPDATE offer SET shipping_paise=0,price_paise=CASE id WHEN 'fm' THEN 100000 WHEN 'pm' THEN 50000 ELSE 200000 END WHERE id IN ('fm','pm','bm')",
);
await pool.query(
  "UPDATE stock SET quantity=10 WHERE offer_id IN ('fm','pm','bm')",
);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  for (const seller of [
    "Folio Supply",
    "Paper & Pencil",
    "Paper & Pencil",
    "Bindery House",
  ]) {
    await p.goto(url + "/products/field-notes");
    await p.getByRole("radio", { name: new RegExp(seller) }).check();
    await p.getByRole("button", { name: "Add to cart" }).click();
    await p.getByRole("heading", { name: "Your cart" }).waitFor();
  }
  await p.getByRole("button", { name: "Place test order" }).click();
  await p.getByRole("heading", { name: "Order confirmed" }).waitFor();
  const id = p.url().split("/").pop(),
    values = async () =>
      Object.fromEntries(
        (await balances(id)).map((r) => [
          r.seller_id,
          [r.cash, r.commission, r.payable, r.recovery, r.disbursed].map(
            Number,
          ),
        ]),
      );
  assert.deepEqual(await values(), {
    folio: [100000, 0, 0, 0, 0],
    paper: [100000, 5000, 95000, 0, 0],
    bind: [200000, 10000, 190000, 0, 0],
  });
  await p.locator("summary").filter({ hasText: "Simulate a refund" }).click();
  await p.getByRole("button", { name: "Refund ₹500.00" }).click();
  await p.getByText("₹3,500.00", { exact: true }).waitFor();
  const {
    rows: [line],
  } = await pool.query(
    "SELECT l.id,b.owner_hash FROM purchase_line l JOIN seller_order s ON s.id=l.suborder_id JOIN basket b ON b.id=s.purchase_id WHERE b.id=$1 AND s.seller_id='paper'",
    [id],
  );
  await Promise.all([
    refundOne(line.owner_hash, id, line.id, 0),
    refundOne(line.owner_hash, id, line.id, 0),
  ]);
  assert.deepEqual(await values(), {
    folio: [100000, 0, 0, 0, 0],
    paper: [50000, 2500, 47500, 0, 0],
    bind: [200000, 10000, 190000, 0, 0],
  });
  await assert.rejects(
    refundOne("another-session", id, line.id, 1),
    /unavailable/,
  );
  await assert.rejects(refundOne(line.owner_hash, id, line.id, 8), /quantity/);
  for (const width of [390, 1440]) {
    await p.setViewportSize({ width, height: 900 });
    await p.reload();
    await p.getByText("₹3,500.00", { exact: true }).waitFor();
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.screenshot({
      path: dir + "/refund-" + width + ".png",
      fullPage: true,
    });
  }
  await Promise.all([simulatePayout(id, "paper"), simulatePayout(id, "paper")]);
  await refundOne(line.owner_hash, id, line.id, 1);
  assert.deepEqual((await values()).paper, [0, 0, 0, 47500, 47500]);
  assert.equal(
    (
      await pool.query(
        "SELECT count(*)::int n FROM fixture_event WHERE sale_id=$1",
        [id],
      )
    ).rows[0].n,
    4,
  );
  console.log(
    "Browser checkout ₹4000; refund ₹500; net ₹3500, commission ₹125, payable ₹2375. Further post-payout refund recorded ₹475 recovery; replay and ownership passed.",
  );
} finally {
  await browser.close();
  await pool.end();
}
