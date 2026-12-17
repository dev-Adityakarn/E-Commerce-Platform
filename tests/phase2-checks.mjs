import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { pool, requireDemo } from "../lib/db.mjs";
import { deleteMediaKeys } from "../lib/media-storage.mjs";
import { SEARCH_RANKING_CONFIG } from "../lib/search-ranking-config.mjs";

requireDemo();

const PORT = Number(process.env.PHASE2_PORT || 3012);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const CHROME_PATH =
  process.env.CHROMIUM_PATH ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const IMG_DIR = path.resolve(".local/test-imgs");
const SHOT_DIR = "/Users/adityakarn/.gemini/antigravity/brain/bd17d824-9e19-4fdc-98c0-5f07241ed34a/scratch/e2e-shots";
mkdirSync(IMG_DIR, { recursive: true });
mkdirSync(SHOT_DIR, { recursive: true });

const TAG = Date.now().toString(36);
const ADMIN_EMAIL = `e2e.p2admin.${TAG}@example.com`;
const SELLER_EMAIL = `e2e.p2seller.${TAG}@example.com`;
const SELLER_ID_COMPLIANT = `e2e-comp-${TAG}`;
const SELLER_ID_INCOMPLETE = `e2e-inc-${TAG}`;

const createdProductIds = [];
const createdBrandIds = [];
const createdCorrectionIds = [];
const createdSearchQueries = [];
const uploadedR2Keys = [];

let nextServer = null;
let browser = null;

async function startProdServer() {
  const proc = spawn("npx", ["next", "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    env: { ...process.env, NODE_ENV: "production", ALLOW_INDEXING: "true" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let logs = "";
  proc.stdout.on("data", (d) => (logs += d.toString()));
  proc.stderr.on("data", (d) => (logs += d.toString()));

  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${BASE_URL}/`);
      if (r.ok) return proc;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  proc.kill("SIGTERM");
  throw new Error(`Timed out starting production server on ${BASE_URL}:\n${logs}`);
}

async function generateTestImages() {
  const colors = [
    { r: 220, g: 205, b: 190 },
    { r: 195, g: 215, b: 225 },
    { r: 205, g: 225, b: 200 },
    { r: 230, g: 210, b: 220 },
    { r: 210, g: 210, b: 230 },
    { r: 235, g: 225, b: 195 },
    { r: 200, g: 220, b: 220 },
    { r: 225, g: 200, b: 200 },
    { r: 215, g: 230, b: 215 },
  ];
  const paths = [];
  for (let i = 0; i < 9; i++) {
    const p = path.join(IMG_DIR, `p${i + 1}.png`);
    await sharp({
      create: { width: 1080, height: 1080, channels: 3, background: colors[i] },
    })
      .png()
      .toFile(p);
    paths.push(p);
  }
  // 10th image < 1000px to verify low-res warning
  const lowPath = path.join(IMG_DIR, "p10-small.png");
  await sharp({
    create: { width: 640, height: 640, channels: 3, background: { r: 230, g: 190, b: 180 } },
  })
    .png()
    .toFile(lowPath);
  paths.push(lowPath);
  return paths;
}

async function setupEphemeralActors() {
  const adminHash = await bcrypt.hash("P2Admin123!", 10);
  const {
    rows: [adminUser],
  } = await pool.query(
    `INSERT INTO user_account (name, email, mobile, password_hash)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    ["Phase2 Admin", ADMIN_EMAIL, "9876540001", adminHash],
  );
  await pool.query(
    `INSERT INTO rbac_user_role (account_id, role_id)
     SELECT $1, id FROM rbac_role WHERE slug = 'super-admin'`,
    [adminUser.id],
  );

  await pool.query(
    `INSERT INTO seller (id, name, kind, trading_paused, business_name, full_address, customer_care_phone, customer_care_email, website, gstin)
     VALUES ($1, $2, 'third_party', false, $3, '42 Indiranagar, Bengaluru 560038', '+91-80-40001122', 'support@e2ecells.example.com', 'https://foliosupply.example.com', '29ABCDE1234F1Z5')`,
    [SELLER_ID_COMPLIANT, `E2E Compliant Power (${TAG})`, `E2E Compliant Power Pvt Ltd (${TAG})`],
  );
  await pool.query(
    `INSERT INTO seller (id, name, kind, trading_paused)
     VALUES ($1, $2, 'third_party', false)`,
    [SELLER_ID_INCOMPLETE, `E2E Incomplete Seller (${TAG})`],
  );

  const selHash = await bcrypt.hash("P2Sel123!", 10);
  const {
    rows: [selUser],
  } = await pool.query(
    `INSERT INTO user_account (name, email, mobile, password_hash, seller_id)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    ["Phase2 Seller", SELLER_EMAIL, "9876540002", selHash, SELLER_ID_INCOMPLETE],
  );
  await pool.query(
    `INSERT INTO rbac_user_role (account_id, role_id)
     SELECT $1, id FROM rbac_role WHERE slug = 'seller'`,
    [selUser.id],
  );

  return { adminId: adminUser.id, sellerUserId: selUser.id };
}

async function cleanupAll(actorIds) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const uids = [actorIds?.adminId, actorIds?.sellerUserId].filter(Boolean);
    if (uids.length > 0) {
      const { rows: extraProds } = await client.query(
        "SELECT id FROM product WHERE created_by = ANY($1::uuid[]) OR seller_id = ANY($2::text[])",
        [uids, [SELLER_ID_COMPLIANT, SELLER_ID_INCOMPLETE]],
      );
      for (const r of extraProds) {
        if (!createdProductIds.includes(r.id)) createdProductIds.push(r.id);
      }
    }

    // Collect any media keys uploaded on created products too
    if (createdProductIds.length > 0) {
      const { rows: pmRows } = await client.query(
        `SELECT key_400, key_800, key_1600 FROM product_media WHERE product_id = ANY($1::text[]) AND is_placeholder = false`,
        [createdProductIds],
      );
      for (const r of pmRows) {
        uploadedR2Keys.push(r.key_400, r.key_800, r.key_1600);
      }

      await client.query("DELETE FROM product_price_history WHERE product_id = ANY($1::text[])", [
        createdProductIds,
      ]);
      await client.query("DELETE FROM product_media WHERE product_id = ANY($1::text[])", [
        createdProductIds,
      ]);
      await client.query("DELETE FROM product_stat_daily WHERE product_id = ANY($1::text[])", [
        createdProductIds,
      ]);
      await client.query(
        "DELETE FROM stock WHERE offer_id IN (SELECT o.id FROM offer o JOIN variant v ON v.id = o.variant_id WHERE v.product_id = ANY($1::text[]))",
        [createdProductIds],
      );
      await client.query(
        "DELETE FROM basket_line WHERE offer_id IN (SELECT o.id FROM offer o JOIN variant v ON v.id = o.variant_id WHERE v.product_id = ANY($1::text[]))",
        [createdProductIds],
      );
      await client.query(
        "DELETE FROM offer WHERE variant_id IN (SELECT id FROM variant WHERE product_id = ANY($1::text[]))",
        [createdProductIds],
      );
      await client.query("DELETE FROM variant WHERE product_id = ANY($1::text[])", [
        createdProductIds,
      ]);
      await client.query("DELETE FROM market_definition WHERE product_id = ANY($1::text[])", [
        createdProductIds,
      ]);
      await client.query("DELETE FROM product_url_redirect WHERE product_id = ANY($1::text[])", [
        createdProductIds,
      ]);
      await client.query("DELETE FROM product_additional_category WHERE product_id = ANY($1::text[])", [
        createdProductIds,
      ]);
      await client.query("DELETE FROM product WHERE id = ANY($1::text[])", [createdProductIds]);
    }

    if (createdBrandIds.length > 0) {
      await client.query("DELETE FROM brand WHERE id = ANY($1::uuid[])", [createdBrandIds]);
    }
    if (createdCorrectionIds.length > 0) {
      await client.query("DELETE FROM search_correction WHERE id = ANY($1::uuid[])", [
        createdCorrectionIds,
      ]);
    }
    if (createdSearchQueries.length > 0) {
      await client.query("DELETE FROM search_query_log WHERE lower(raw_query) = ANY($1::text[])", [
        createdSearchQueries.map((s) => s.toLowerCase()),
      ]);
    }

    if (uids.length > 0) {
      await client.query("DELETE FROM user_session WHERE account_id = ANY($1::uuid[])", [uids]);
      await client.query("DELETE FROM rbac_user_role WHERE account_id = ANY($1::uuid[])", [uids]);
      await client.query("DELETE FROM user_account WHERE id = ANY($1::uuid[])", [uids]);
    }

    await client.query("DELETE FROM warehouse WHERE seller_id = ANY($1::text[])", [
      [SELLER_ID_COMPLIANT, SELLER_ID_INCOMPLETE],
    ]);
    await client.query("DELETE FROM seller WHERE id = ANY($1::text[])", [
      [SELLER_ID_COMPLIANT, SELLER_ID_INCOMPLETE],
    ]);
    await client.query("DELETE FROM auth_rate_limit WHERE bucket_key LIKE $1", [`%${TAG}%`]);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    console.error("Cleanup DB error:", e);
  } finally {
    client.release();
  }

  // Clean R2 test uploads
  if (uploadedR2Keys.length > 0) {
    try {
      const delRes = await deleteMediaKeys(uploadedR2Keys);
      console.log(`Cleanup: deleted ${delRes.deleted} temporary R2 object key(s).`);
    } catch (e) {
      console.warn("Cleanup R2 warning:", e.message);
    }
  }

  rmSync(IMG_DIR, { recursive: true, force: true });
}

let actorIds = null;

try {
  console.log("Starting production server on", BASE_URL);
  nextServer = await startProdServer();
  actorIds = await setupEphemeralActors();
  const imgPaths = await generateTestImages();

  browser = await chromium.launch({
    executablePath: CHROME_PATH,
    args: ["--no-sandbox"],
  });

  // Lookup key category IDs
  const { rows: cats } = await pool.query(
    `SELECT id, slug, category_number FROM market_category
     WHERE slug IN ('18650-cells', 'smart-bms', 'e-rickshaw-batteries', 'portable-spot-welders', 'prismatic-cells')`,
  );
  const catMap = Object.fromEntries(cats.map((c) => [c.slug, c]));

  // =========================================================================
  // CHECK 2: Admin Create + 10-Image R2 Upload + Reorder + Alt + Rich Editor + XSS + Word Paste
  // =========================================================================
  const adminCtx = await browser.newContext({ viewport: { width: 1360, height: 960 } });
  const adminPage = await adminCtx.newPage();
  const adminErrors = [];
  adminPage.on("pageerror", (e) => adminErrors.push(e.message));
  adminPage.on("console", (m) => {
    if (m.type() === "error") adminErrors.push(m.text());
  });

  await adminPage.goto(`${BASE_URL}/login?next=/admin/products`);
  await adminPage.locator("#login-email").fill(ADMIN_EMAIL);
  await adminPage.locator("#login-password").fill("P2Admin123!");
  await adminPage.locator(".auth-form button[type=submit]").click();
  await adminPage.waitForURL((u) => u.pathname === "/admin/products");
  await adminPage.getByRole("button", { name: "+ Add product" }).click();

  // Create/Select category & brand via UI
  const testBrandName = `ZettaCell-${TAG}`;
  await adminPage.locator("#prod-brand-select").locator("..").locator("input").fill(testBrandName);
  await adminPage.locator("#prod-brand-select").locator("..").getByRole("button", { name: "Add" }).click();
  await adminPage.waitForFunction(
    (name) => {
      const sel = document.querySelector("#prod-brand-select");
      return sel && Array.from(sel.options).some((o) => o.text.includes(name));
    },
    testBrandName,
  );
  const {
    rows: [newBrand],
  } = await pool.query("SELECT id FROM brand WHERE lower(name) = lower($1)", [testBrandName]);
  if (newBrand) createdBrandIds.push(newBrand.id);

  // Select Primary category = 18650 Cells inside modal
  await adminPage.locator(".admin-modal-body select.admin-select").first().selectOption(catMap["18650-cells"].id);

  const testTitle = `${testBrandName} INR18650-28P High-Drain 2800mAh 3.6V 25A Lithium Cell`;
  const testMpn = `INR18650-28P-${TAG}`;
  await adminPage.locator("#prod-mpn").fill(testMpn);
  await adminPage.locator("#prod-sku").fill(`SKU-${TAG}`);
  await adminPage.locator("#prod-name").fill(testTitle);
  await adminPage.locator("#prod-price").fill("449");
  await adminPage.locator("#prod-mrp").fill("599");
  await adminPage.locator("#prod-stock").fill("25");
  await adminPage.locator("#prod-seller").selectOption(SELLER_ID_COMPLIANT);

  // Upload all 10 PNGs via UI multi-file input (intercept upload responses to record R2 keys for cleanup)
  const uploadedFromIntercept = [];
  const pendingUploadParses = [];
  adminPage.on("response", (resp) => {
    if (resp.url().includes("/api/admin/upload") && resp.status() === 200) {
      pendingUploadParses.push(
        resp
          .json()
          .then((j) => {
            if (j?.key400) uploadedFromIntercept.push(j.key400, j.key800, j.key1600);
          })
          .catch(() => {}),
      );
    }
  });

  const photoInput = adminPage.locator('input[type="file"][multiple]').first();
  await photoInput.setInputFiles(imgPaths);
  await adminPage.waitForFunction(
    () => document.body.innerText.includes("Product Images (10 / 10"),
    { timeout: 60000 },
  );
  await Promise.all(pendingUploadParses);
  uploadedR2Keys.push(...uploadedFromIntercept);

  // Verify <1000px warning renders for the 640x640 image
  await adminPage.getByText("<1000px (blurry zoom)").waitFor();

  // Edit alt text on image #1 & #2, then move image #2 left to become Main #1
  const alt1Input = adminPage.getByLabel("Alt text for image 1", { exact: true });
  const alt2Input = adminPage.getByLabel("Alt text for image 2", { exact: true });
  await alt1Input.fill("Original photo one view");
  await alt2Input.fill("Reordered primary angle shot");
  await adminPage.getByRole("button", { name: "Move image 2 left", exact: true }).click();
  assert.equal(await adminPage.getByLabel("Alt text for image 1", { exact: true }).inputValue(), "Reordered primary angle shot");

  // Author Rich Description using TipTap toolbar + Word messy paste + XSS payload
  await adminPage.getByRole("button", { name: "Heading 2" }).click();
  await adminPage.locator(".ProseMirror").click();
  await adminPage.keyboard.type("Electrical Characteristics");
  await adminPage.keyboard.press("Enter");
  await adminPage.getByRole("button", { name: "Bold" }).click();
  await adminPage.keyboard.type("High drain performance.");
  await adminPage.keyboard.press("Enter");
  await adminPage.getByRole("button", { name: "Bullet list" }).click();
  await adminPage.keyboard.type("Continuous 25A rating");
  await adminPage.keyboard.press("Enter");
  await adminPage.keyboard.press("Enter");
  await adminPage.getByRole("button", { name: "Insert table" }).click();

  // Simulate Word paste with inline red font, Comic Sans, and XSS payload
  await adminPage.locator(".ProseMirror").evaluate((el) => {
    const dt = new DataTransfer();
    dt.setData(
      "text/html",
      '<p class="MsoNormal" style="color:red;font-family:Comic Sans MS;font-size:28pt"><span style="mso-spacerun:yes">Clean Word paragraph</span></p><script>window.__xss=1</script><img src="x" onerror="window.__xss=2">',
    );
    const ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
    el.dispatchEvent(ev);
  });

  // Add Key Features, Legal compliance, Specs, and official Source Link
  await adminPage.getByPlaceholder("Feature bullet 1").first().fill("Continuous discharge current up to 25A");
  await adminPage.locator("#prod-generic").fill("18650 Lithium-Ion Cylindrical Cell");
  await adminPage.locator("#prod-origin").fill("South Korea");
  await adminPage.locator("#prod-netqty").fill("1 piece");
  await adminPage.locator("#prod-mfg-name").fill("ZettaCell Corp");
  await adminPage.locator("#prod-mfg-addr").fill("Cheonan-si, Chungcheongnam-do, South Korea");
  await adminPage.locator("label").filter({ hasText: "Product is imported" }).locator("input").click();
  await adminPage.locator("#prod-imp-name").fill("E2E Compliant Power Pvt Ltd");
  await adminPage.locator("#prod-imp-addr").fill("42 Indiranagar, Bengaluru 560038");
  await adminPage.locator("#prod-care").fill("+91-80-40001122");
  await adminPage.locator("#prod-certs").fill("BIS, IEC 62133, UN38.3");
  await adminPage.locator("#prod-hsn").fill("85076000");

  const fillSpec = async (labelPrefix, val) => {
    const field = adminPage
      .locator(".admin-modal-body .admin-field .admin-field")
      .filter({ hasText: new RegExp(`^${labelPrefix}`, "i") })
      .first();
    const inp = field.locator("input, select").first();
    const tag = await inp.evaluate((e) => e.tagName.toLowerCase());
    if (tag === "select") await inp.selectOption(String(val));
    else await inp.fill(String(val));
  };
  await fillSpec("chemistry", "NMC");
  await fillSpec("voltage", "3.6");
  await fillSpec("capacity \\(Ah\\)", "2.8");
  await fillSpec("capacity \\(mAh\\)", "2800");
  await fillSpec("Max discharge", "25");

  await adminPage.getByPlaceholder("https://manufacturer.com/datasheet...").first().fill("https://www.molicel.com/INR18650-28P-test");
  await adminPage.locator("label").filter({ hasText: "Specs verified against official datasheet" }).locator("input").click();

  // Checklist should now say Ready to publish
  await adminPage.getByText("Publish Checklist (Ready to publish)").waitFor();

  await adminPage.getByRole("button", { name: "Save Live" }).click();
  await adminPage.getByText(`Published "${testTitle}" Live.`).waitFor({ timeout: 15000 });

  const {
    rows: [pMain],
  } = await pool.query("SELECT id, slug, code, price_paise FROM product WHERE mpn = $1", [testMpn]);
  assert.ok(pMain, "Live created product should exist in DB");
  createdProductIds.push(pMain.id);

  // Add 30-day qualifying prior price history (₹599 10 days ago) so Check 10 validates discount display!
  await pool.query(
    `INSERT INTO product_price_history (product_id, price_paise, mrp_paise, recorded_at)
     VALUES ($1, 59900, 59900, NOW() - interval '10 days')`,
    [pMain.id],
  );

  // Check admin screenshot before closing
  await adminPage.screenshot({ path: `${SHOT_DIR}/admin-products.png`, fullPage: false });
  assert.deepEqual(adminErrors, [], `Admin errors: ${adminErrors.join("; ")}`);
  await adminCtx.close();
  console.log("CHECK 2 PASSED: 10-image R2 upload, <1000px warning, reorder, alt edit, rich editor toolbar + Word paste + XSS strip -> Save Live.");

  // =========================================================================
  // CHECK 3 & 10 & 11: PDP Storefront Desktop & Mobile 4x Slowdown + JSON-LD + Prior Price
  // =========================================================================
  const pdpPath = `/products/${pMain.slug}/${pMain.code}`;
  const pdpDesktopCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const pdpPage = await pdpDesktopCtx.newPage();
  const pdpErrors = [];
  pdpPage.on("pageerror", (e) => pdpErrors.push(e.message));
  pdpPage.on("console", (m) => {
    if (m.type() === "error") pdpErrors.push(m.text());
  });

  await pdpPage.goto(`${BASE_URL}${pdpPath}`);
  await pdpPage.locator("h1.pdp-h1").waitFor();

  // Verify zero XSS execution & stripped Word messy styles
  assert.equal(await pdpPage.evaluate(() => window.__xss), undefined);
  const descSectionHtml = await pdpPage.locator("#pdp-description").innerHTML();
  assert.match(descSectionHtml, /Electrical Characteristics/);
  assert.match(descSectionHtml, /Clean Word paragraph/);
  assert.ok(!/Comic Sans/i.test(descSectionHtml), "Word font-family must be stripped");
  assert.ok(!/color:\s*red/i.test(descSectionHtml), "Word inline color must be stripped");
  assert.ok(!/<script|onerror/i.test(descSectionHtml), "XSS tags/attributes must be stripped");

  // Verify Check 10: 30-day prior lowest price badge renders when history qualifies
  await pdpPage.locator(".pdp-discount-badge").filter({ hasText: /prior lowest ₹599/i }).waitFor();

  // Verify Check 11: JSON-LD Product + BreadcrumbList + no fake ratings
  const ldScripts = await pdpPage.locator('script[type="application/ld+json"]').allTextContents();
  const parsedLd = ldScripts.map((s) => JSON.parse(s));
  const prodLd = parsedLd.find((x) => x["@type"] === "Product");
  const crumbLd = parsedLd.find((x) => x["@type"] === "BreadcrumbList");
  assert.ok(prodLd && crumbLd, "Both Product and BreadcrumbList JSON-LD required");
  assert.equal(prodLd.mpn, testMpn);
  assert.equal(prodLd.offers.priceCurrency, "INR");
  assert.equal(Array.isArray(prodLd.image) && prodLd.image.length, 10, "Product JSON-LD should include 10 R2 images");
  assert.equal(prodLd.aggregateRating, undefined, "No fabricated AggregateRating");
  assert.equal(prodLd.review, undefined, "No fabricated Review");

  // Desktop Gallery interactions + hover zoom + Lightbox keyboard nav
  const thumbBtns = pdpPage.locator(".pdp-thumb");
  assert.equal(await thumbBtns.count(), 10);
  await thumbBtns.nth(2).click();
  await pdpPage.locator(".pdp-main-stage").hover();
  await pdpPage.locator(".pdp-main-stage").click();
  await pdpPage.locator(".pdp-lightbox").waitFor();
  await pdpPage.keyboard.press("ArrowRight");
  await pdpPage.keyboard.press("Escape");
  assert.equal(await pdpPage.locator(".pdp-lightbox").count(), 0);
  await pdpPage.screenshot({ path: `${SHOT_DIR}/pdp-desktop.png`, fullPage: false });
  await pdpDesktopCtx.close();

  // Mobile 4x CPU slowdown swipe across all 10 images + CLS measurement
  const pdpMobCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const mobPage = await pdpMobCtx.newPage();
  const cdp = await pdpMobCtx.newCDPSession(mobPage);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

  await mobPage.goto(`${BASE_URL}${pdpPath}`);
  await mobPage.locator(".pdp-mobile-strip").waitFor();
  // Measure CLS during load + swipes
  await mobPage.evaluate(() => {
    window.__cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (!e.hadRecentInput) window.__cls += e.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });

  // Swipe / snap through all 10 mobile slides cleanly under 4x CPU slowdown
  await mobPage.locator(".pdp-counter").waitFor();
  for (let i = 1; i < 10; i++) {
    await mobPage.locator(".pdp-mobile-strip").evaluate((strip, idx) => {
      const slide = strip.querySelectorAll(".pdp-mobile-slide")[idx];
      if (slide) slide.scrollIntoView({ behavior: "instant", block: "nearest", inline: "start" });
    }, i);
    await mobPage.waitForTimeout(40);
  }
  await mobPage.waitForFunction(() => {
    const t = document.querySelector(".pdp-counter")?.textContent || "";
    const imgs = document.querySelectorAll(".pdp-mobile-slide img").length;
    return t.includes("10 / 10") && imgs === 10;
  });
  const measuredCls = await mobPage.evaluate(() => window.__cls || 0);
  assert.ok(measuredCls <= 0.1, `Mobile CLS too high: ${measuredCls}`);
  await mobPage.screenshot({ path: `${SHOT_DIR}/pdp-mobile.png`, fullPage: false });
  await pdpMobCtx.close();
  assert.deepEqual(pdpErrors, [], `PDP console errors: ${pdpErrors.join("; ")}`);
  console.log(`CHECK 3 & 10 & 11 PASSED: 10-image desktop lightbox + mobile 4x CPU swipe (CLS=${measuredCls.toFixed(4)}), prior price & JSON-LD valid.`);

  // =========================================================================
  // CHECK 4: Mobile Lighthouse on Live 10-Image PDP
  // =========================================================================
  const lhOut = path.resolve(".local/lighthouse-pdp.json");
  execFileSync(
    path.resolve("node_modules/.bin/lighthouse"),
    [
      `${BASE_URL}${pdpPath}`,
      "--only-categories=performance,accessibility,seo",
      "--output=json",
      `--output-path=${lhOut}`,
      '--chrome-flags=--headless=new --no-sandbox',
      "--quiet",
    ],
    { env: { ...process.env, CHROME_PATH } },
  );
  const lhJson = JSON.parse((await import("node:fs")).readFileSync(lhOut, "utf8"));
  rmSync(lhOut, { force: true });
  const perf = Math.round((lhJson.categories.performance.score || 0) * 100);
  const a11y = Math.round((lhJson.categories.accessibility.score || 0) * 100);
  const seo = Math.round((lhJson.categories.seo.score || 0) * 100);
  const lcpMs = Math.round(lhJson.audits["largest-contentful-paint"]?.numericValue || 0);
  const lhCls = Number((lhJson.audits["cumulative-layout-shift"]?.numericValue || 0).toFixed(4));
  console.log(`CHECK 4 LIGHTHOUSE MOBILE PDP: Perf=${perf}, A11y=${a11y}, SEO=${seo}, LCP=${lcpMs}ms, CLS=${lhCls}`);
  if (perf < 90 || a11y < 95 || seo < 95 || lcpMs > 2500 || lhCls > 0.1) {
    for (const cat of ["performance", "accessibility", "seo"]) {
      for (const ref of lhJson.categories[cat].auditRefs) {
        const a = lhJson.audits[ref.id];
        if (a.score !== null && a.score < 1) {
          console.log(`  LH[${cat}] ${ref.id}: score=${a.score} val=${a.displayValue || ""}`);
        }
      }
    }
    const lcpBd = lhJson.audits["lcp-breakdown-insight"];
    if (lcpBd?.details?.items?.[0]?.items) {
      console.log("  LCP Breakdown:", JSON.stringify(lcpBd.details.items[0].items));
    }
  }
  assert.ok(perf >= 90, `Lighthouse Performance ${perf} < 90`);
  assert.ok(a11y >= 95, `Lighthouse Accessibility ${a11y} < 95`);
  assert.ok(seo >= 95, `Lighthouse SEO ${seo} < 95`);
  assert.ok(lcpMs <= 2500, `Lighthouse LCP ${lcpMs}ms > 2500ms`);
  assert.ok(lhCls <= 0.1, `Lighthouse CLS ${lhCls} > 0.1`);

  // =========================================================================
  // SEED TEMP LIVE FIXTURES FOR CHECKS 5, 6, 7, 8, 9, 10 (No-discount baseline)
  // =========================================================================
  const seedAdminSessionCookieCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const utilPage = await seedAdminSessionCookieCtx.newPage();
  await utilPage.goto(`${BASE_URL}/login?next=/admin`);
  await utilPage.locator("#login-email").fill(ADMIN_EMAIL);
  await utilPage.locator("#login-password").fill("P2Admin123!");
  await utilPage.locator(".auth-form button[type=submit]").click();
  await utilPage.waitForURL((u) => u.pathname === "/admin");
  await utilPage.getByRole("heading", { name: "Dashboard" }).waitFor();

  const apiCreateLive = async (payload) => {
    const r = await utilPage.evaluate(async (body) => {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      return { status: res.status, data: await res.json() };
    }, payload);
    const created = r.data?.product || r.data;
    if (created?.id) createdProductIds.push(created.id);
    assert.equal(r.status, 201, `Expected 201 creating ${payload.mpn}, got ${r.status}: ${JSON.stringify(r.data)}`);
    assert.ok(created?.id, `Missing created id in response: ${JSON.stringify(r.data)}`);
    return created;
  };

  // Fixture 1: No-discount baseline (no 30d history) + Samsung 2600mAh / 2.6Ah
  const pSam = await apiCreateLive({
    name: `E2E Samsung INR18650-26E 2600mAh 3.7V Cell ${TAG}`,
    brand: "Samsung SDI",
    mpn: `INR18650-26E-${TAG}`,
    seller_id: SELLER_ID_COMPLIANT,
    primary_category_id: catMap["18650-cells"].id,
    price_rupees: 299,
    mrp_rupees: 399,
    stock_qty: 40,
    country_of_origin: "South Korea",
    manufacturer_name: "Samsung SDI Co Ltd",
    manufacturer_address: "Yongin-si, South Korea",
    net_quantity: "1 piece",
    specs_verified: true,
    key_features: ["2600 mAh capacity 2.6Ah 18650 cylindrical NMC cell"],
    specs: { chemistry: "NMC", voltage: 3.7, "capacity (Ah)": 2.6, capacity: 2600, "Max discharge": 5.2 },
    source_links: ["https://www.samsungsdi.com/lithium-ion-battery/index.html"],
    media: [{ key_400: uploadedR2Keys[0], key_800: uploadedR2Keys[1], key_1600: uploadedR2Keys[2], alt_text: "Samsung 26E test photo", width: 1080, height: 1080 }],
    status: "Live",
  });
  // Verify Check 10 negative case: NO 30-day prior-price discount badge on pSam
  const samRawHtml = await (await fetch(`${BASE_URL}/products/${pSam.slug}/${pSam.code}`)).text();
  const samText = samRawHtml.replace(/<[^>]+>/g, "");
  assert.ok(!/prior lowest/i.test(samText), "Must NOT show fake prior lowest without 30-day history");
  assert.match(samText, /MRP\s*₹399/i);

  // Fixture 2: Hyphenated model (INR-18650-P28A) In-stock
  const pP28A = await apiCreateLive({
    name: `E2E Molicel INR-18650-P28A 2800mAh 35A Cell ${TAG}`,
    brand: "Molicel",
    mpn: `INR-18650-P28A-${TAG}`,
    seller_id: SELLER_ID_COMPLIANT,
    primary_category_id: catMap["18650-cells"].id,
    price_rupees: 520,
    mrp_rupees: 650,
    stock_qty: 15,
    country_of_origin: "Taiwan",
    manufacturer_name: "E-One Moli Energy",
    manufacturer_address: "Tainan, Taiwan",
    net_quantity: "1 piece",
    specs_verified: true,
    key_features: ["High-discharge 35A 18650 INR-18650-P28A cell"],
    specs: { chemistry: "NMC", voltage: 3.6, "capacity (Ah)": 2.8, capacity: 2800, "Max discharge": 35 },
    source_links: ["https://www.molicel.com/products-applications/explore-by-product/"],
    media: [{ key_400: uploadedR2Keys[0], key_800: uploadedR2Keys[1], key_1600: uploadedR2Keys[2], alt_text: "Molicel P28A", width: 1080, height: 1080 }],
    status: "Live",
  });

  // Fixture 3: Out-of-stock matching item (must rank BELOW in-stock P28A)
  const pP28AOos = await apiCreateLive({
    name: `E2E Molicel INR-18650-P28A OutOfStock Batch ${TAG}`,
    brand: "Molicel",
    mpn: `INR-18650-P28A-OOS-${TAG}`,
    seller_id: SELLER_ID_COMPLIANT,
    primary_category_id: catMap["18650-cells"].id,
    price_rupees: 510,
    mrp_rupees: 650,
    stock_qty: 0,
    country_of_origin: "Taiwan",
    manufacturer_name: "E-One Moli Energy",
    manufacturer_address: "Tainan, Taiwan",
    net_quantity: "1 piece",
    specs_verified: true,
    specs: { chemistry: "NMC", voltage: 3.6, capacity: 2800, "Max discharge": 35 },
    source_links: ["https://www.molicel.com/products-applications/explore-by-product/"],
    media: [{ key_400: uploadedR2Keys[0], key_800: uploadedR2Keys[1], key_1600: uploadedR2Keys[2], alt_text: "OOS cell", width: 1080, height: 1080 }],
    status: "Live",
  });

  // Fixture 4: LiFePO4 / E-Rickshaw / TOTO synonym fixture + Spot welder needle fixture
  const pErick = await apiCreateLive({
    name: `E2E Heavy-Duty E-Rickshaw Battery 48V 100Ah LiFePO4 Pack ${TAG}`,
    brand: "Okaya",
    mpn: `ERICK-48V-100AH-${TAG}`,
    seller_id: SELLER_ID_COMPLIANT,
    primary_category_id: catMap["e-rickshaw-batteries"].id,
    price_rupees: 28500,
    mrp_rupees: 32000,
    stock_qty: 5,
    country_of_origin: "India",
    manufacturer_name: "Okaya Power Pvt Ltd",
    manufacturer_address: "New Delhi, India",
    net_quantity: "1 pack",
    specs_verified: true,
    key_features: ["48V 100Ah LiFePO4 e-rickshaw battery pack"],
    specs: { chemistry: "LiFePO4", voltage: 48, "capacity (Ah)": 100 },
    source_links: ["https://www.okayapower.com/"],
    media: [{ key_400: uploadedR2Keys[0], key_800: uploadedR2Keys[1], key_1600: uploadedR2Keys[2], alt_text: "E-Rickshaw pack", width: 1080, height: 1080 }],
    status: "Live",
  });
  const pNeedle = await apiCreateLive({
    name: `E2E Copper Spot Welder Needle Electrode Pair ${TAG}`,
    brand: "Glitter",
    mpn: `SPOT-NEEDLE-${TAG}`,
    seller_id: SELLER_ID_COMPLIANT,
    primary_category_id: catMap["portable-spot-welders"].id,
    price_rupees: 250,
    mrp_rupees: 350,
    stock_qty: 30,
    country_of_origin: "China",
    manufacturer_name: "Glitter Welding Equipment",
    manufacturer_address: "Shenzhen, China",
    net_quantity: "1 pair",
    specs_verified: true,
    key_features: ["Alumina copper spot welder needle electrode pin"],
    specs: {},
    source_links: ["https://www.glitterwelder.com/"],
    media: [{ key_400: uploadedR2Keys[0], key_800: uploadedR2Keys[1], key_1600: uploadedR2Keys[2], alt_text: "Spot welder needle", width: 1080, height: 1080 }],
    status: "Live",
  });

  // =========================================================================
  // CHECK 5: Multi-select filters, URL sync + Back/Forward, Mobile Filter Sheet
  // =========================================================================
  const fCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const fPage = await fCtx.newPage();
  await fPage.goto(`${BASE_URL}/categories/18650-cells/${catMap["18650-cells"].category_number}`);
  await fPage.locator(".fc-sidebar").waitFor();

  // Toggle "In stock only" + multi-select Origin (South Korea + Taiwan) -> URL updates
  await fPage.locator(".fc-sidebar label.fc-check").filter({ hasText: "In stock only" }).locator("input").click();
  await fPage.waitForURL(/in_stock=1/);
  await fPage.locator(".fc-sidebar label.fc-check").filter({ hasText: "South Korea" }).locator("input").click();
  await fPage.waitForURL(/origin=South/);
  await fPage.locator(".fc-main section.marketcards article").first().waitFor();

  const countBeforeBack = await fPage.locator(".fc-main section.marketcards article").count();
  assert.ok(countBeforeBack >= 1);
  await fPage.reload();
  assert.match(fPage.url(), /in_stock=1/);
  assert.match(fPage.url(), /origin=South/);
  await fPage.goBack();
  await fPage.waitForURL((u) => !u.toString().includes("origin=South"));
  await fPage.getByRole("button", { name: "Clear all" }).first().click();
  await fPage.waitForURL((u) => !u.toString().includes("in_stock=1"));
  await fPage.screenshot({ path: `${SHOT_DIR}/category-filters-desktop.png`, fullPage: false });

  // Search reveals category filters when filtering by category
  await fPage.goto(`${BASE_URL}/search?q=18650`);
  await fPage.locator(".fc-sidebar").waitFor();
  await fCtx.close();

  // Mobile filter drawer + live draft count
  const mFiltCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const mfPage = await mFiltCtx.newPage();
  await mfPage.goto(`${BASE_URL}/categories/18650-cells/${catMap["18650-cells"].category_number}`);
  await mfPage.locator(".fc-mobile-sticky-bar button").filter({ hasText: "Filter" }).click();
  await mfPage.locator('.fc-fullscreen-sheet[aria-label="Filter products"]').waitFor();
  await mfPage.locator('.fc-fullscreen-sheet button').filter({ hasText: /Apply filters \(\d+ results\)/ }).click();
  await mFiltCtx.close();
  console.log("CHECK 5 PASSED: Category & Search multi-select filters, URL persistence, goBack, Clear all, and mobile filter sheet.");

  // =========================================================================
  // CHECK 6, 7, 8, 9: Search Cases, Timing <100ms/<300ms, Admin Rule, Zero-Results & Ranking Parity
  // =========================================================================
  const searchJson = async (qs) => {
    const r = await fetch(`${BASE_URL}/api/search?${qs}`);
    assert.equal(r.status, 200);
    return r.json();
  };

  // Hyphen / No-hyphen match
  const resNoHyphen = await searchJson(`q=${encodeURIComponent("INR18650P28A")}&facets=1`);
  assert.ok(resNoHyphen.products.some((p) => p.id === pP28A.id), "No-hyphen query must find INR-18650-P28A");

  // In-stock ranks before OOS for identical model match
  const resStockOrder = await searchJson(`q=${encodeURIComponent(`INR-18650-P28A ${TAG}`)}&facets=1`);
  const idxIn = resStockOrder.products.findIndex((p) => p.id === pP28A.id);
  const idxOos = resStockOrder.products.findIndex((p) => p.id === pP28AOos.id);
  assert.ok(idxIn >= 0 && idxOos >= 0 && idxIn < idxOos, "In-stock item must rank ahead of OOS item");

  // Unit equivalence (2.6Ah -> 2600mAh), Synonym (LFP -> LiFePO4), Typo/Colloquial ("e rikshaw battery", "erickshaw battery", "toto battery"), Part name ("spot welder needle"), Stopword ("18650 price")
  assert.ok((await searchJson("q=2.6Ah&facets=1")).products.some((p) => p.id === pSam.id), "2.6Ah must match 2600mAh cell");
  assert.ok((await searchJson("q=LFP&facets=1")).products.some((p) => p.id === pErick.id), "LFP must match LiFePO4 pack");
  assert.ok((await searchJson("q=e+rikshaw+battery&facets=1")).products.some((p) => p.id === pErick.id), "e rikshaw battery must match");
  assert.ok((await searchJson("q=erickshaw+battery&facets=1")).products.some((p) => p.id === pErick.id), "erickshaw battery must match");
  assert.ok((await searchJson("q=toto+battery&facets=1")).products.some((p) => p.id === pErick.id), "toto battery must match");
  assert.ok((await searchJson("q=spot+welder+needle&facets=1")).products.some((p) => p.id === pNeedle.id), "spot welder needle must match");
  assert.ok((await searchJson("q=18650+price&facets=1")).products.some((p) => p.id === pSam.id), "18650 price stopword must match 18650");

  // Negative check: numeric typo 18561 must NOT blindly fuzzy-match 18650
  const negNum = await searchJson("q=18561&facets=1");
  assert.ok(!negNum.products.some((p) => p.name.includes("18650")), "Unconfigured 18561 must not fuzzy-match 18650");

  // Admin UI one-way search correction rule: add 18560 -> 18650 in /admin/search
  await utilPage.goto(`${BASE_URL}/admin/search`);
  await utilPage.getByRole("button", { name: /Corrections/i }).click();
  await utilPage.locator("#corr-wrong").fill("18560");
  await utilPage.locator("#corr-fixed").fill("18650");
  await utilPage.getByRole("button", { name: "Save rule" }).click();
  await utilPage.locator("code", { hasText: "18560" }).waitFor();
  const {
    rows: [corrRow],
  } = await pool.query("SELECT id FROM search_correction WHERE wrong_term = '18560'");
  if (corrRow) createdCorrectionIds.push(corrRow.id);
  const res18560 = await searchJson("q=18560&facets=1");
  assert.ok(res18560.products.some((p) => p.name.includes("18650")), "Admin correction 18560 -> 18650 must find 18650 products");

  // Latency measurement (5 warm runs)
  const acTimes = [];
  const fullTimes = [];
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    await fetch(`${BASE_URL}/api/search?q=18650`);
    acTimes.push(performance.now() - t0);
    const t1 = performance.now();
    await fetch(`${BASE_URL}/api/search?q=18650&facets=1`);
    fullTimes.push(performance.now() - t1);
  }
  const med = (arr) => [...arr].sort((a, b) => a - b)[Math.floor(arr.length / 2)];
  const acMed = Math.round(med(acTimes));
  const fullMed = Math.round(med(fullTimes));
  console.log(`CHECK 7 TIMING: Autocomplete median=${acMed}ms (<100ms), Full search median=${fullMed}ms (<300ms)`);
  assert.ok(acMed < 100, `Autocomplete median ${acMed}ms >= 100ms`);
  assert.ok(fullMed < 300, `Full search median ${fullMed}ms >= 300ms`);

  // Check 8: Zero-result search logs + fallback UI + Admin report visibility
  const zeroQ = `xyzzynonexistent${TAG}`;
  createdSearchQueries.push(zeroQ);
  await utilPage.goto(`${BASE_URL}/search?q=${encodeURIComponent(zeroQ)}`);
  await utilPage.getByText(/No exact matches found/i).waitFor();
  await fetch(`${BASE_URL}/api/search?q=${encodeURIComponent(zeroQ)}&facets=1&log=1`);
  await utilPage.goto(`${BASE_URL}/admin/search`);
  await utilPage.getByRole("button", { name: /Search Reports/i }).click();
  await utilPage.locator(".admin-card", { hasText: "Searches with no results" }).getByText(zeroQ).waitFor({ timeout: 10000 });

  // Check 9: /how-we-rank-search-results matches SEARCH_RANKING_CONFIG
  const rankHtml = await (await fetch(`${BASE_URL}/how-we-rank-search-results`)).text();
  assert.match(rankHtml, /Zero paid search placement/);
  for (const f of SEARCH_RANKING_CONFIG.factors) {
    assert.ok(rankHtml.includes(`${f.weightPercent}%`), `Missing factor weight ${f.weightPercent}% on disclosure page`);
  }

  // =========================================================================
  // CHECK 12: Checklist & Seller Compliance Gating (HTTP 400 with exact missingFields)
  // =========================================================================
  const incPublish = await utilPage.evaluate(async ({ catId, sid }) => {
    const r = await fetch("/api/admin/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Incomplete Cell Test Product",
        primary_category_id: catId,
        seller_id: sid,
        status: "Live",
      }),
    });
    return { status: r.status, data: await resJsonSafe(r) };
    async function resJsonSafe(res) {
      try {
        return await res.json();
      } catch {
        return {};
      }
    }
  }, { catId: catMap["18650-cells"].id, sid: SELLER_ID_INCOMPLETE });
  assert.equal(incPublish.status, 400, "Publishing incomplete product Live must return 400");
  assert.ok(Array.isArray(incPublish.data.missingFields) && incPublish.data.missingFields.length >= 4);
  assert.ok(incPublish.data.missingFields.some((f) => /seller/i.test(f)), "Missing seller legal compliance must block publish");
  console.log("CHECK 6, 7, 8, 9, 12 PASSED.");
  await seedAdminSessionCookieCtx.close();

  // =========================================================================
  // CHECK 13: All Starter Products Verification & Storefront No-Error Smoke Sweep
  // =========================================================================
  const {
    rows: [audit],
  } = await pool.query(`
    SELECT
      count(*) FILTER (WHERE p.id LIKE 'st-%' AND NOT EXISTS (SELECT 1 FROM admin_activity_log l WHERE l.entity_id = p.id))::int AS total_unedited_starters,
      count(*) FILTER (WHERE p.id LIKE 'st-%' AND NOT EXISTS (SELECT 1 FROM admin_activity_log l WHERE l.entity_id = p.id) AND p.status <> 'Draft')::int AS bad_status,
      count(*) FILTER (WHERE p.id LIKE 'st-%' AND NOT EXISTS (SELECT 1 FROM admin_activity_log l WHERE l.entity_id = p.id) AND p.specs_verified = true)::int AS bad_verified,
      count(*) FILTER (WHERE p.id LIKE 'st-%' AND NOT EXISTS (SELECT 1 FROM admin_activity_log l WHERE l.entity_id = p.id) AND (p.price_paise IS NOT NULL OR p.mrp_paise IS NOT NULL OR p.stock_qty <> 0))::int AS bad_price_stock,
      count(*) FILTER (WHERE p.id LIKE 'st-%' AND NOT EXISTS (SELECT 1 FROM admin_activity_log l WHERE l.entity_id = p.id) AND p.seller_id <> 'folio')::int AS bad_seller,
      count(*) FILTER (WHERE p.id LIKE 'st-%' AND (array_to_string(p.source_links, ' ') LIKE '%vertexaisearch%' OR coalesce(cardinality(p.source_links), 0) = 0))::int AS bad_links
    FROM product p
  `);
  console.log("CHECK 13 STARTER PRODUCTS AUDIT:", audit);
  assert.ok(audit.total_unedited_starters >= 250, "Expected >=250 unedited starter drafts");
  assert.equal(audit.bad_status, 0);
  assert.equal(audit.bad_verified, 0);
  assert.equal(audit.bad_price_stock, 0);
  assert.equal(audit.bad_seller, 0);
  assert.equal(audit.bad_links, 0);

  // Capture final clean desktop/mobile home & search screenshots
  const sCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const sPage = await sCtx.newPage();
  const homeErrors = [];
  sPage.on("pageerror", (e) => homeErrors.push(e.message));
  await sPage.goto(`${BASE_URL}/`);
  await sPage.locator("#home-cats-heading").waitFor();
  await sPage.screenshot({ path: `${SHOT_DIR}/home-desktop.png`, fullPage: false });
  await sPage.goto(`${BASE_URL}/search?q=18650`);
  await sPage.locator(".fc-main").waitFor();
  await sPage.screenshot({ path: `${SHOT_DIR}/search-desktop.png`, fullPage: false });
  assert.deepEqual(homeErrors, []);
  await sCtx.close();

  console.log("ALL PHASE 2 CHECKS (2 THROUGH 13) PASSED CLEANLY.");
} finally {
  if (browser) await browser.close();
  await cleanupAll(actorIds);
  if (nextServer) {
    nextServer.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 400));
  }
  await pool.end();
}
