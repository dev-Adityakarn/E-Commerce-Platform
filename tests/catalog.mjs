import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { issueCode, redeem } from "../lib/work.mjs";
import { desk, draft, transition } from "../lib/listings.mjs";
import { pool, requireDemo } from "../lib/db.mjs";
requireDemo();
if (process.env.DISPOSABLE_CHECKOUT_DB !== "yes")
  throw Error("Requires disposable checkout DB.");
const port = Number(process.env.CATALOG_TEST_PORT || 3031),
  url = "http://127.0.0.1:" + port;
const directory = process.env.SCREENSHOT_DIR || ".local/catalog";
mkdirSync(directory, { recursive: true });
let server;
async function start() {
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    { stdio: "ignore" },
  );
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null)
      throw Error("App process exited; check test port");
    if (
      await fetch(url)
        .then((r) => r.ok)
        .catch(() => false)
    )
      return;
    await wait(150);
  }
  throw Error("App did not start");
}
async function stop() {
  if (server && server.exitCode === null) {
    const ended = once(server, "exit");
    server.kill("SIGTERM");
    await ended;
  }
}
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const title = "Studio Pocket Journal " + randomUUID().slice(0, 5);
try {
  await start();
  const editor = await browser.newPage({
      viewport: { width: 390, height: 844 },
    }),
    moderator = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    }),
    buyer = await browser.newPage({ viewport: { width: 390, height: 844 } });
  for (const [p, role] of [
    [editor, "catalog-editor"],
    [moderator, "catalog-review"],
  ]) {
    await p.goto(url + "/work");
    await p.getByLabel("One-time access code").fill(await issueCode(role));
    await p.getByRole("button", { name: "Sign in" }).click();
    await p.waitForURL("**/work/catalog");
  }
  const editorToken = await redeem(await issueCode("catalog-editor")),
    reviewer = await redeem(await issueCode("catalog-review"));
  assert.equal(await desk(await redeem(await issueCode("paper-team"))), null);
  const attrs = {
    name: title,
    description: "A pocket notebook with ruled ivory pages.",
    category: "Notebooks",
    format: "A6",
    pages: 96,
    colour: "Ochre",
    price: 34900,
    quantity: 5,
  };
  await assert.rejects(
    draft(editorToken, { ...attrs, pages: 17 }),
    /attributes/,
  );
  await assert.rejects(draft(reviewer, attrs), /Employee access/);
  for (const [label, value] of [
    ["Product name", title],
    ["Description", attrs.description],
    ["Pages", "96"],
    ["Cover colour", "Ochre"],
    ["Item price (INR paise)", "34900"],
    ["Warehouse units", "5"],
  ])
    await editor.getByLabel(label, { exact: true }).fill(value);
  await editor.getByLabel("Format", { exact: true }).selectOption("A6");
  await editor.screenshot({path:directory+"/employee-390.png",fullPage:true});
  await editor.getByRole("button", { name: "Save draft" }).click();
  const card = editor.locator("section.parcel").filter({ hasText: title });
  await card.getByRole("button", { name: "Submit for review" }).click();
  const id = (await desk(editorToken)).rows.find((r) => r.name === title).id;
  await assert.rejects(transition(editorToken, id, "Approved"), /role/);
  await assert.rejects(transition(reviewer, id, "Published"), /state/);
  await buyer.goto(url + "/?q=" + encodeURIComponent(title));
  await buyer.getByText("No products match this search.").waitFor();
  await moderator.reload();
  const review = moderator.locator("section.parcel").filter({ hasText: title });
  await review.getByRole("button", { name: "Approve" }).click();
  await moderator.screenshot({path:directory+"/moderator-1440.png",fullPage:true});
  await review.getByRole("button", { name: "Publish" }).click();
  await review.getByText("Published", { exact: true }).waitFor();
  await Promise.all([
    transition(reviewer, id, "Published"),
    transition(reviewer, id, "Published"),
  ]);
  await stop();
  await start();
  await buyer.reload();
  await buyer.getByRole("link", { name: title }).waitFor();
  await buyer.goto(url);
  await buyer.getByLabel("Search catalog").fill("Studio Pocket");
  await buyer.getByRole("button", { name: "Search" }).click();
  for (const width of [390, 1440]) {
    await buyer.setViewportSize({ width, height: 900 });
    await buyer.getByRole("link", { name: title }).waitFor();
    assert(
      await buyer.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await buyer.screenshot({
      path: directory + "/shelf-" + width + ".png",
      fullPage: true,
    });
  }
  await buyer.getByRole("link", { name: title }).click();
  await buyer.getByRole("button", { name: "Add to cart" }).click();
  await buyer.getByRole("button", { name: "Place test order" }).click();
  await buyer.getByRole("heading", { name: "Order confirmed" }).waitFor();
  await stop();
  await start();
  await buyer.reload();
  await buyer.getByText(title, { exact: true }).first().waitFor();
  assert.equal(
    (await pool.query("SELECT quantity FROM stock WHERE offer_id=$1", [id]))
      .rows[0].quantity,
    4,
  );
  console.log(
    "Role scopes, invalid attributes, draft, review, publication retry, hidden prepublication listing, search across process restart, purchase and stock passed.",
  );
} finally {
  await browser.close();
  await stop();
  await pool.end();
}
