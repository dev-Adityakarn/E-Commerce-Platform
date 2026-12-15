import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { pool, requireDemo } from "../lib/db.mjs";
import { issueCode, redeem, queue, advance } from "../lib/work.mjs";
import { checkout, receipt } from "../lib/checkout.mjs";
requireDemo();
if (process.env.DISPOSABLE_CHECKOUT_DB !== "yes")
  throw Error("Run in disposable demo checkout DB");
const url = process.env.TEST_URL || "http://127.0.0.1:3000";
const dest = process.env.SCREENSHOT_DIR || ".local/work-captures";
mkdirSync(dest, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const buyer = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  await buyer.goto(url);
  await buyer
    .getByRole("link", { name: "Fieldwork Notebook", exact: true })
    .click();
  await buyer.getByRole("button", { name: "Add to cart" }).click();
  await buyer.getByRole("link", { name: /Continue shopping/ }).click();
  await buyer.getByRole("radio", { name: /Paper & Pencil/ }).check();
  await buyer.getByRole("button", { name: "Add to cart" }).click();
  await buyer.getByRole("button", { name: "Place test order" }).click();
  await buyer.getByRole("heading", { name: "Order confirmed" }).waitFor();
  const id = buyer.url().split("/").pop();
  const {
    rows: [cart],
  } = await pool.query("SELECT owner_hash FROM basket WHERE id=$1", [id]);
  const first = await receipt(cart.owner_hash, id);
  assert.equal(new Set(first.map((l) => l.invoice_no)).size, 2);
  await checkout(cart.owner_hash, id, "retry");
  assert.deepEqual(await receipt(cart.owner_hash, id), first);
  const paper = first.find((l) => l.seller_id === "paper"),
    store = first.find((l) => l.seller_id === "folio");
  const tokens = {};
  for (const who of [
    "paper-team",
    "store-ops",
    "bind-team",
    "platform-admin",
  ]) {
    const code = await issueCode(who);
    tokens[who] = await redeem(code);
    assert.equal(await redeem(code), null);
  }
  for (const [who, allowed] of [
    ["paper-team", [paper.suborder]],
    ["store-ops", [store.suborder]],
    ["bind-team", []],
    ["platform-admin", [paper.suborder, store.suborder]],
  ]) {
    const rows = (await queue(tokens[who])).rows;
    assert.deepEqual(
      rows
        .filter((r) => first.some((l) => l.suborder === r.id))
        .map((r) => r.id)
        .sort(),
      allowed.sort(),
    );
  }
  assert.equal(
    await queue(tokens["paper-team"].replace("paper-team", "platform-admin")),
    null,
  );
  assert.equal(
    await advance(tokens["store-ops"], paper.suborder, "Reserved"),
    false,
  );
  assert.equal(
    await advance(tokens["paper-team"], store.suborder, "Reserved"),
    false,
  );
  assert.equal(
    await advance(tokens["paper-team"], paper.suborder, "Dispatched"),
    false,
  );
  const staff = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  await staff.goto(url + "/work");
  await staff
    .getByLabel("One-time access code")
    .fill(await issueCode("paper-team"));
  await staff.getByRole("button", { name: "Sign in" }).click();
  const group = staff
    .locator(".parcel")
    .filter({ hasText: "DEMO-" + paper.invoice_no });
  await group.getByRole("button", { name: "Mark packed" }).click();
  await group.getByRole("button", { name: "Mark dispatched" }).click();
  await group.getByText("Dispatched", { exact: true }).waitFor();
  assert.equal(
    await advance(tokens["paper-team"], paper.suborder, "Packed"),
    false,
  );
  await buyer.reload();
  const shipped = buyer
    .locator(".parcel")
    .filter({ hasText: "Paper & Pencil" });
  await shipped.getByText("Dispatched", { exact: true }).waitFor();
  await buyer
    .locator(".parcel")
    .filter({ hasText: "Folio Supply" })
    .getByText("Reserved", { exact: true })
    .waitFor();
  await shipped.locator("summary").click();
  await shipped.getByText("Invoice total ₹838.50").waitFor();
  for (const [page, name] of [
    [staff, "queue"],
    [buyer, "invoice"],
  ]) {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.screenshot({
        path: dest + "/" + name + "-" + width + ".png",
        fullPage: true,
      });
    }
  }
  console.log(
    "Mixed purchase, four role scopes, tamper rejection, single-use code, invoice uniqueness/retry, transitions and buyer shipment views passed.",
  );
} finally {
  await browser.close();
  await pool.end();
}
