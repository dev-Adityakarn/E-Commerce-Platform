import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { pool, requireDemo } from "../lib/db.mjs";
import { issueCode, redeem } from "../lib/work.mjs";
import {
  category,
  sharedProduct,
  saveOffer,
  desk,
  moderate,
  evolveTemplate,
  correctProduct,
  recordIdentity,
  proposeDuplicate,
  decideDuplicate,
} from "../lib/market.mjs";
requireDemo();
if (process.env.DISPOSABLE_CHECKOUT_DB !== "yes")
  throw Error("Disposable database required.");
const url = process.env.TEST_URL || "http://127.0.0.1:3000",
  dir = process.env.SCREENSHOT_DIR || ".local/versions";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const who = async (id) => redeem(await issueCode(id));
async function session(id, path, width) {
  const p = await browser.newPage({ viewport: { width, height: 900 } });
  await p.goto(url + "/work/sign-in");
  await p.getByLabel("One-time access code").fill(await issueCode(id));
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.waitForURL(/\/work(\/catalog)?$/);
  await p.goto(url + path);
  return p;
}
const rev = async (id) =>
  (
    await pool.query(
      "SELECT attrs,version FROM market_definition WHERE product_id=$1",
      [id],
    )
  ).rows[0];
try {
  const admin = await who("platform-admin"),
    mod = await who("catalog-review"),
    paper = await who("paper-team"),
    bind = await who("bind-team"),
    suffix = randomUUID().slice(0, 6);
  const parent = await category(
      admin,
      "Studio objects " + suffix,
      null,
      "Material",
    ),
    cat = await category(admin, "Ceramic cups " + suffix, parent, "Capacity");
  const product = (n, attrs, variant = "Ivory") =>
    sharedProduct(
      admin,
      cat,
      n + " " + suffix,
      "Glazed ceramic with an ivory finish.",
      variant,
      attrs,
    );
  const old = await product("Ivory tasting cup", {
    Material: "Stoneware",
    Capacity: "250 ml",
  });
  async function publish(token, variant, sku, price, units) {
    const id = await saveOffer(token, {
      variant,
      sku: sku + suffix,
      price,
      units,
    });
    let d = (await desk(token)).drafts.find((r) => r.id === id);
    await moderate(token, id, d.revision, "Submit");
    d = (await desk(token)).drafts.find((r) => r.id === id);
    await moderate(mod, id, d.revision, "Approve");
    return id;
  }
  const first = await publish(paper, old.variantId, "OLD", 59950, 9);
  const settings = await session("platform-admin", "/work/templates", 1440),
    section = settings
      .locator("section.parcel")
      .filter({ hasText: "Ceramic cups " + suffix });
  await section.locator("summary").click();
  await section.getByLabel("Attribute name").fill("Capacity");
  await section.getByLabel("Type", { exact: true }).selectOption("integer");
  await section.getByRole("button", { name: "Create next version" }).click();
  await section.getByText("Version 2", { exact: true }).waitFor();
  await evolveTemplate(
    admin,
    parent,
    1,
    "Material",
    "choice",
    "Stoneware, Porcelain",
  );
  assert.deepEqual(await rev(old.id), {
    attrs: { Material: "Stoneware", Capacity: "250 ml" },
    version: 1,
  });
  await assert.rejects(
    evolveTemplate(admin, cat, 3, "Material", "text"),
    /inherited/,
  );
  await assert.rejects(
    product("Invalid", { Material: "Plastic", Capacity: 250 }),
    /permitted/,
  );
  await assert.rejects(
    product("Invalid", { Material: "Stoneware", Capacity: "250 ml" }),
    /Capacity/,
  );
  const buyer = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  await buyer.goto(url + "/products/" + old.id);
  await buyer.getByText("250 ml", { exact: true }).waitFor();
  await buyer.getByText("₹599.50 delivered").waitFor();
  const moderator = await session("catalog-review", "/work/templates", 390),
    review = moderator
      .locator("section.parcel")
      .filter({ hasText: "Ivory tasting cup " + suffix });
  await review.getByLabel("Capacity", { exact: true }).fill("250");
  await review
    .getByLabel("Material", { exact: true })
    .selectOption("Stoneware");
  await moderator.screenshot({
    path: dir + "/template-review-390.png",
    fullPage: true,
  });
  await review
    .getByRole("button", { name: "Approve corrected attributes" })
    .click();
  await review.waitFor({ state: "detached" });
  assert.deepEqual(await rev(old.id), {
    attrs: { Capacity: 250, Material: "Stoneware" },
    version: 3,
  });
  await assert.rejects(
    correctProduct(mod, old.id, 1, 3, { Capacity: 250, Material: "Stoneware" }),
    /changed/,
  );
  const next = await product("Studio tasting cup", {
      Capacity: 250,
      Material: "Stoneware",
    }),
    multi = await product("Set of two cups", {
      Capacity: 250,
      Material: "Stoneware",
    }),
    different = await product(
      "Charcoal tasting cup",
      { Capacity: 250, Material: "Stoneware" },
      "Charcoal",
    );
  const second = await publish(bind, next.variantId, "NEW", 57900, 5);
  for (const [p, pack] of [
    [old, 1],
    [next, 1],
    [multi, 2],
    [different, 1],
  ])
    await recordIdentity(admin, p.id, "Studio Works", "T250", pack);
  await assert.rejects(
    proposeDuplicate(admin, old.id, multi.id, "Check candidate match"),
    /pack size/,
  );
  await assert.rejects(
    proposeDuplicate(admin, old.id, different.id, "Check candidate match"),
    /Variant sets/,
  );
  const snap = async () =>
    (
      await pool.query(
        "SELECT o.id,o.merchant_sku,o.seller_id,o.price_paise,s.warehouse_id,s.quantity FROM offer o JOIN stock s ON s.offer_id=o.id WHERE o.id IN ($1,$2) ORDER BY o.id",
        [first, second],
      )
    ).rows;
  const cart = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const history = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  for (const page of [cart, history]) {
    await page.goto(url + "/products/" + old.id);
    await page.getByRole("button", { name: /Add to cart/ }).click();
    await page.getByRole("heading", { name: "Your cart" }).waitFor();
    assert.equal(await page.locator('input[name="offer"]').inputValue(), first);
  }
  await history.getByRole("button", { name: "Place test order" }).click();
  await history.getByRole("heading", { name: "Order confirmed" }).waitFor();
  const receiptText = await history.locator(".parcel").innerText();
  const invoice = history.locator(".parcel details");
  await invoice.locator("summary").click();
  const invoiceText = await invoice.innerText();
  const before = await snap();
  assert.equal(before.length, 2);
  assert.equal(before.find(o => o.id === first).quantity, 8);
  const request = await proposeDuplicate(
    admin,
    old.id,
    next.id,
    "Matching maker, model, single unit and ivory variant.",
  );
  await assert.rejects(decideDuplicate(paper, request, true), /unavailable/);
  await moderator.goto(url + "/work/duplicates");
  const pair = moderator
    .locator("section.parcel")
    .filter({ hasText: "Ivory tasting cup " + suffix });
  await pair.getByRole("button", { name: "Approve redirect" }).click();
  await pair.getByText("Approved", { exact: true }).waitFor();
  await decideDuplicate(mod, request, true);
  const res = await fetch(url + "/products/" + old.id, { redirect: "manual" });
  assert.equal(res.status, 308);
  assert.equal(
    new URL(res.headers.get("location"), url).pathname,
    "/products/" + next.id,
  );
  await buyer.goto(url + "/products/" + old.id);
  await buyer.waitForURL("**/products/" + next.id);
  await buyer.getByText("₹599.50 delivered").waitFor();
  await buyer.getByText("₹579.00 delivered").waitFor();
  await buyer.setViewportSize({ width: 1440, height: 900 });
  await buyer.screenshot({ path: dir + "/canonical-1440.png", fullPage: true });
  assert.deepEqual(await snap(), before);
  await cart.reload();
  await cart.getByText("Studio tasting cup " + suffix, { exact: true }).waitFor();
  assert.equal(await cart.locator('input[name="offer"]').inputValue(), first);
  assert.equal(await cart.locator(".parcel h2").innerText(), await history.locator(".parcel h2").innerText());
  await cart.screenshot({path: dir + "/consolidated-cart-390.png", fullPage: true});
  await history.reload();
  assert.equal(await history.locator(".parcel").innerText(), receiptText);
  await invoice.locator("summary").click();
  assert.equal(await invoice.innerText(), invoiceText);
  assert.ok(invoiceText.includes("Ivory tasting cup " + suffix));
  await history.screenshot({path: dir + "/historical-receipt-1440.png", fullPage: true});
  await cart.getByRole("button", {name:"Place test order"}).click();
  await cart.getByRole("heading",{name:"Order confirmed"}).waitFor();
  assert.deepEqual(await snap(), before.map(o => o.id === first ? {...o, quantity: o.quantity - 1} : o));
  await assert.rejects(
    saveOffer(paper, {
      variant: old.variantId,
      sku: "OBSOLETE",
      price: 100,
      units: 1,
    }),
    /shared variant/,
  );
  await assert.rejects(
    proposeDuplicate(admin, next.id, old.id, "Check reverse route"),
    /chain/,
  );
  console.log(
    "Pinned versions, inherited typed rules, moderated correction, stale revision, multipack/variant exclusions, authorisation, 308 route and both sellers preserved.",
  );
} finally {
  await browser.close();
  await pool.end();
}
