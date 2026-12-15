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
  moderate,
  importOffers,
  desk,
} from "../lib/market.mjs";
requireDemo();
if (process.env.DISPOSABLE_CHECKOUT_DB !== "yes")
  throw Error("Requires disposable demo DB.");
const url = process.env.TEST_URL || "http://127.0.0.1:3000",
  dir = process.env.SCREENSHOT_DIR || ".local/market";
mkdirSync(dir, { recursive: true });
const suffix = randomUUID().slice(0, 6),
  parent = "Homeware " + suffix,
  child = "Pour-over brewers " + suffix,
  name =
    "हस्तनिर्मित स्टोनवेयर · Everyday pour-over brewer with glazed ivory finish " +
    suffix;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
async function login(who, width) {
  const p = await browser.newPage({ viewport: { width, height: 900 } });
  await p.goto(url + "/work/sign-in");
  await p.getByLabel("One-time access code").fill(await issueCode(who));
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.waitForURL(/\/work(\/catalog)?$/);
  await p.goto(url + "/work/market");
  return p;
}
try {
  const admin = await login("platform-admin", 1440),
    paper = await login("paper-team", 390),
    bind = await login("bind-team", 390),
    mod = await login("catalog-review", 1440);
  const token = async (who) => redeem(await issueCode(who)),
    adminToken = await token("platform-admin"),
    paperToken = await token("paper-team"),
    bindToken = await token("bind-team"),
    modToken = await token("catalog-review");
  await assert.rejects(
    category(await token("store-ops"), child, null, "Capacity"),
    /unavailable/,
  );
  for (const [title, base, keys] of [
    [parent, null, "Material"],
    [child, parent, "Capacity"],
  ]) {
    await admin.getByLabel("Category name").fill(title);
    if (base)
      await admin.getByLabel("Parent category").selectOption({ label: base });
    await admin.getByLabel("Required attributes").fill(keys);
    await admin.getByRole("button", { name: "Create category" }).click();
    await admin.getByRole("link", { name: title, exact: true }).waitFor();
  }
  const empty = await browser.newPage();
  await empty.goto(url);
  await empty.getByRole("link", { name: child, exact: true }).click();
  await empty.getByText("No published offers in this category yet.").waitFor();
  await empty.close();
  const cat = (await desk(adminToken)).categories.find((r) => r.name === child);
  await assert.rejects(
    sharedProduct(
      adminToken,
      cat.id,
      name,
      "A ceramic brewer for paper filters.",
      "Ivory",
      { Capacity: "450 ml" },
    ),
    /Material/,
  );
  await admin.getByRole("link", { name: child, exact: true }).click();
  await admin.getByLabel("Product name").fill(name);
  await admin
    .getByLabel("Description")
    .fill("Glazed stoneware with a fluted interior for paper filters.");
  await admin.getByLabel("Variant name").fill("Ivory");
  await admin.getByLabel("Material").fill("Glazed stoneware");
  await admin.getByLabel("Capacity").fill("450 ml");
  await admin.getByRole("button", { name: "Create shared product" }).click();
  await admin.waitForURL("**/work/market");
  const v = (await desk(adminToken)).variants.find((r) => r.name === name);
  await paper.reload();
  await paper.getByLabel("Shared variant").selectOption(v.id);
  await paper.getByLabel("Merchant SKU").fill("DRIP-" + suffix);
  await paper.getByLabel("Item price (paise)").fill("149900");
  await paper.getByLabel("Available units").fill("7");
  await paper.getByRole("button", { name: "Save draft" }).click();
  const draft = await paper
    .locator("section.parcel")
    .filter({ hasText: "DRIP-" + suffix });
  await draft.getByRole("button", { name: "Submit for review" }).click();
  await draft.getByText(/Submitted/).waitFor();
  let a = (await desk(paperToken)).drafts.find((r) => r.variant_id === v.id);
  assert.equal(
    (await desk(bindToken)).drafts.some((r) => r.id === a.id),
    false,
  );
  await assert.rejects(
    saveOffer(bindToken, {
      id: a.id,
      revision: a.revision,
      variant: v.id,
      sku: a.sku,
      price: 100,
      units: 0,
    }),
    /unavailable/,
  );
  await assert.rejects(
    moderate(paperToken, a.id, a.revision, "Approve"),
    /unavailable/,
  );
  await assert.rejects(
    moderate(modToken, a.id, a.revision, "Return", " "),
    /reason/,
  );
  await pool.query(
    "UPDATE market_definition SET attrs=attrs-'Material' WHERE product_id=(SELECT product_id FROM variant WHERE id=$1)",
    [v.id],
  );
  try {
    await assert.rejects(
      moderate(modToken, a.id, a.revision, "Approve"),
      /Material/,
    );
  } finally {
    await pool.query(
      "UPDATE market_definition SET attrs=attrs||jsonb_build_object('Material','Glazed stoneware') WHERE product_id=(SELECT product_id FROM variant WHERE id=$1)",
      [v.id],
    );
  }
  await mod.reload();
  const review = mod
    .locator("section.parcel")
    .filter({ hasText: a.sku })
    .filter({ hasText: "Paper & Pencil" });
  await review.getByLabel("Return reason").fill("Confirm the launch price.");
  await review.getByRole("button", { name: "Send back" }).click();
  await review.getByText(/Return reason · Confirm/).waitFor();
  await paper.reload();
  await draft.locator("summary").click();
  await draft.getByLabel("Item price (paise)").fill("139950");
  await draft.getByRole("button", { name: "Save changes" }).click();
  await draft.getByRole("button", { name: "Submit for review" }).click();
  await draft.getByText(/Submitted/).waitFor();
  await mod.reload();
  await review.getByRole("button", { name: "Approve and publish" }).click();
  await review.getByText(/Published/).waitFor();
  const row = {
    variant: v.id,
    key: "import-" + suffix,
    sku: a.sku,
    price: 129900,
    units: 3,
  };
  const bad = {
    ...row,
    key: row.key + "-2",
    sku: "SPARE-" + suffix,
    price: -2,
  };
  await bind.reload();
  await bind.getByText("Bulk import", { exact: true }).click();
  const input = bind.getByLabel("Import rows");
  const submit = bind.getByRole("button", { name: "Import drafts" });
  const status = bind.getByRole("status");
  const cards = bind.locator("section.parcel");
  const goodCard = cards.filter({ hasText: row.sku });
  const fixedCard = cards.filter({ hasText: bad.sku });
  await bind
    .getByText("Current store · Bindery House · Independent seller")
    .waitFor();
  await input.fill(JSON.stringify([row, bad], null, 2));
  await input.press("Tab");
  assert(await submit.evaluate((e) => e === document.activeElement));
  await submit.press("Enter");
  await status.getByText("Row 2 · Check item price in paise.").waitFor();
  await goodCard.waitFor();
  assert.equal(await fixedCard.count(), 0);
  assert(await submit.evaluate((e) => e === document.activeElement));
  assert.equal(await status.getAttribute("aria-live"), "polite");
  assert.equal(await status.getAttribute("aria-atomic"), "true");
  await bind.screenshot({
    path: dir + "/import-error-390.png",
    fullPage: true,
  });
  await input.fill(JSON.stringify([{ ...bad, price: 119900 }], null, 2));
  // Drop the server response after processing: the client cannot know whether the row committed.
  await bind.route("**/work/market", async (route) => {
    if (route.request().method() === "POST") {
      await route.fetch();
      await route.abort("failed");
    } else await route.continue();
  });
  await submit.press("Enter");
  await status.getByText(/Connection interrupted/).waitFor();
  assert((await input.inputValue()).includes(bad.key));
  await bind.unroute("**/work/market");
  await submit.press("Enter");
  await status.getByText("Row 1 · Already imported").waitFor();
  await fixedCard.waitFor();
  assert.equal(await goodCard.count(), 1);
  assert.equal(await fixedCard.count(), 1);
  assert(await submit.evaluate((e) => e === document.activeElement));
  for (const width of [390, 1440]) {
    await bind.setViewportSize({ width, height: 900 });
    assert(
      await bind.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await bind.screenshot({
      path: dir + "/import-repaired-" + width + ".png",
      fullPage: true,
    });
  }
  await bind.reload();
  await fixedCard.waitFor();
  assert.equal(await goodCard.count(), 1);
  assert.equal(await fixedCard.count(), 1);
  const store = await login("store-ops", 390);
  await store.getByText("Current store · Folio Supply · First-party").waitFor();
  assert.equal(
    await store.locator("section.parcel").filter({ hasText: bad.sku }).count(),
    0,
  );
  const storeToken = await token("store-ops");
  await saveOffer(storeToken, { ...row, sku: "STORE-" + suffix });
  await store.reload();
  await store
    .locator("section.parcel")
    .filter({ hasText: "STORE-" + suffix })
    .waitFor();
  await bind.reload();
  assert.equal(await cards.filter({ hasText: "STORE-" + suffix }).count(), 0);
  await store.close();
  assert.equal(
    (await importOffers(bindToken, [{ ...row, price: 1 }]))[0].status,
    "Row key already used for different data.",
  );
  const other = bind.locator("section.parcel").filter({ hasText: a.sku });
  await other.getByRole("button", { name: "Submit for review" }).click();
  await other.getByText(/Submitted/).waitFor();
  await mod.reload();
  const otherReview = mod
    .locator("section.parcel")
    .filter({ hasText: a.sku })
    .filter({ hasText: "Bindery House" });
  await otherReview
    .getByRole("button", { name: "Approve and publish" })
    .click();
  await otherReview.getByText(/Published/).waitFor();
  const buyer = await browser.newPage();
  await buyer.goto(url);
  await buyer.getByRole("link", { name: child, exact: true }).click();
  await buyer.getByRole("link", { name, exact: true }).click();
  for (const width of [390, 1440]) {
    await buyer.setViewportSize({ width, height: 900 });
    await buyer.getByText("₹1,399.50 delivered").waitFor();
    await buyer.getByText("₹1,299.00 delivered").waitFor();
    assert(
      await buyer.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await buyer.screenshot({
      path: dir + "/offers-" + width + ".png",
      fullPage: true,
    });
  }
  await buyer
    .getByRole("button", { name: "Add to cart from Bindery House" })
    .click();
  await buyer.getByText("Your cart", { exact: true }).first().waitFor();
  const state = (
    await pool.query(
      "SELECT o.seller_id,o.price_paise,s.quantity FROM offer o JOIN stock s ON s.offer_id=o.id WHERE o.variant_id=$1 ORDER BY o.seller_id",
      [v.id],
    )
  ).rows;
  assert.deepEqual(state, [
    { seller_id: "bind", price_paise: 129900, quantity: 3 },
    { seller_id: "paper", price_paise: 139950, quantity: 7 },
  ]);
  assert.deepEqual(
    (
      await pool.query(
        "SELECT action FROM market_audit WHERE subject=$1 ORDER BY id",
        [a.id],
      )
    ).rows.map((r) => r.action),
    [
      "Draft saved",
      "Submitted",
      "Returned",
      "Draft saved",
      "Submitted",
      "Published",
    ],
  );
  console.log(
    "New child category, inherited fields, tenant boundaries, send-back/repair, same-SKU independent sellers, audited publication, row-level import correction/replay and responsive comparison passed.",
  );
} finally {
  await browser.close();
  await pool.end();
}
