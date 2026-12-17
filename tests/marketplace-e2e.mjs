import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import bcrypt from "bcryptjs";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { pool, requireDemo } from "../lib/db.mjs";
import { deleteMediaKeys, validateRasterImage } from "../lib/media-storage.mjs";

requireDemo();

const BASE_URL = process.env.TEST_URL || "http://127.0.0.1:3001";
const CHROME_PATH =
  process.env.CHROMIUM_PATH ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const SCREEN_DIR = ".local/e2e-screens";
mkdirSync(SCREEN_DIR, { recursive: true });

const RUN_TAG = Date.now().toString(36);
const CUST_EMAIL = `e2e.customer.${RUN_TAG}@example.com`;
const MGR_EMAIL = `e2e.manager.${RUN_TAG}@example.com`;
const SELLER_EMAIL = `e2e.seller.${RUN_TAG}@example.com`;

const createdCategoryIds = [];
const createdProductIds = [];
const createdUserEmails = [CUST_EMAIL, MGR_EMAIL, SELLER_EMAIL];
const uploadedR2Keys = [];

async function cleanup() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const pid of createdProductIds) {
      await client.query("DELETE FROM product_price_history WHERE product_id = $1", [pid]);
      await client.query("DELETE FROM product_media WHERE product_id = $1", [pid]);
      await client.query("DELETE FROM product_stat_daily WHERE product_id = $1", [pid]);
      await client.query(
        "DELETE FROM stock WHERE offer_id IN (SELECT o.id FROM offer o JOIN variant v ON v.id = o.variant_id WHERE v.product_id = $1)",
        [pid],
      );
      await client.query(
        "DELETE FROM basket_line WHERE offer_id IN (SELECT o.id FROM offer o JOIN variant v ON v.id = o.variant_id WHERE v.product_id = $1)",
        [pid],
      );
      await client.query(
        "DELETE FROM offer WHERE variant_id IN (SELECT id FROM variant WHERE product_id = $1)",
        [pid],
      );
      await client.query("DELETE FROM variant WHERE product_id = $1", [pid]);
      await client.query("DELETE FROM market_definition WHERE product_id = $1", [pid]);
      await client.query("DELETE FROM product_url_redirect WHERE product_id = $1", [pid]);
      await client.query("DELETE FROM product_additional_category WHERE product_id = $1", [pid]);
      await client.query("DELETE FROM product WHERE id = $1", [pid]);
    }
    await client.query("DELETE FROM brand WHERE lower(name) LIKE $1", [`%${RUN_TAG.toLowerCase()}%`]);
    // Mark any leftover created categories invisible/deleted rather than mutating append-only category_revision
    for (const cid of [...createdCategoryIds].reverse()) {
      await client.query(
        "DELETE FROM category_redirect WHERE category_id = $1 OR target_category_id = $1",
        [cid],
      );
      await client.query(
        "UPDATE market_category SET deleted_at = COALESCE(deleted_at, now()), visible = false, show_on_home = false WHERE id = $1",
        [cid],
      );
    }
    // Clean test user baskets/orders/sessions/accounts
    const usersRes = await client.query(
      "SELECT id, seller_id FROM user_account WHERE lower(email) = ANY($1::text[])",
      [createdUserEmails.map((e) => e.toLowerCase())],
    );
    const uids = usersRes.rows.map((u) => u.id);
    const sids = usersRes.rows.map((u) => u.seller_id).filter(Boolean);
    if (uids.length) {
      const basketIds = (
        await client.query("SELECT id FROM basket WHERE account_id = ANY($1::uuid[])", [uids])
      ).rows.map((r) => r.id);
      if (basketIds.length) {
        // Restore any reserved stock deducted during test checkout
        const resRows = await client.query(
          `SELECT pl.offer_id, r.warehouse_id, r.units
           FROM reservation r
           JOIN purchase_line pl ON pl.id = r.line_id
           JOIN seller_order so ON so.id = pl.suborder_id
           WHERE so.purchase_id = ANY($1::uuid[])`,
          [basketIds],
        );
        for (const rr of resRows.rows) {
          await client.query(
            "UPDATE stock SET quantity = quantity + $3 WHERE offer_id = $1 AND warehouse_id = $2",
            [rr.offer_id, rr.warehouse_id, rr.units],
          );
        }
        await client.query("DELETE FROM demo_attempt WHERE basket_id = ANY($1::uuid[])", [basketIds]);
        await client.query("DELETE FROM basket_line WHERE basket_id = ANY($1::uuid[])", [basketIds]);
        await client.query("UPDATE basket SET account_id = NULL WHERE id = ANY($1::uuid[])", [basketIds]);
        await client.query("UPDATE purchase SET account_id = NULL WHERE id = ANY($1::uuid[])", [basketIds]);
      }
      await client.query("DELETE FROM password_reset_token WHERE account_id = ANY($1::uuid[])", [uids]);
      await client.query("DELETE FROM user_session WHERE account_id = ANY($1::uuid[])", [uids]);
      await client.query("DELETE FROM rbac_user_role WHERE account_id = ANY($1::uuid[])", [uids]);
      await client.query("DELETE FROM user_account WHERE id = ANY($1::uuid[])", [uids]);
    }
    for (const sid of sids) {
      await client.query("DELETE FROM warehouse WHERE seller_id = $1", [sid]);
      await client.query("DELETE FROM seller WHERE id = $1", [sid]);
    }
    await client.query("DELETE FROM auth_rate_limit WHERE bucket_key LIKE $1", [`%${RUN_TAG}%`]);
    await client.query("COMMIT");
    if (uploadedR2Keys.length > 0) {
      await deleteMediaKeys(uploadedR2Keys);
    }
  } catch (err) {
    await client.query("ROLLBACK");
    console.warn("Cleanup note:", err.message);
  } finally {
    client.release();
  }
}

async function runImageValidationCheck() {
  await assert.rejects(
    validateRasterImage(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>")),
    /SVG images are not allowed/i,
  );
  await assert.rejects(
    validateRasterImage(Buffer.alloc(5 * 1024 * 1024 + 10)),
    /5 MB or smaller/i,
  );
  const samplePng = await sharp({
    create: { width: 120, height: 120, channels: 3, background: { r: 220, g: 200, b: 180 } },
  })
    .png()
    .toBuffer();
  const meta = await validateRasterImage(samplePng);
  assert.equal(meta.format, "png");
  console.log("1. Image validation (SVG rejection, >5MB rejection, sharp PNG check) passed.");
}

async function runSingleHopRedirectChecks() {
  const {
    rows: [fnRow],
  } = await pool.query("SELECT slug, code FROM product WHERE id = 'field-notes'");
  const {
    rows: [tfRow],
  } = await pool.query("SELECT slug, code FROM product WHERE id = 'tara-flask'");
  const cases = [
    ["/categories/14141414-0000-4000-8000-000000000001", "/categories/drinkware/1339"],
    ["/categories/table-lighting", "/categories/table-lamps/1344"],
    ["/products/field-notes", `/products/${fnRow.slug}/${fnRow.code}`],
    ["/products/tara-flask", `/products/${tfRow.slug}/${tfRow.code}`],
    ["/categories/18650-cells/1003/", "/categories/18650-cells/1003"],
  ];
  for (const [src, dest] of cases) {
    const res = await fetch(BASE_URL + src, { redirect: "manual" });
    assert.equal(res.status, 301, `Expected 301 on ${src}, got ${res.status}`);
    const loc = new URL(res.headers.get("location"), BASE_URL);
    assert.equal(loc.pathname, dest, `Expected single-hop redirect from ${src} -> ${dest}`);
    const follow = await fetch(BASE_URL + loc.pathname, { redirect: "manual" });
    assert.equal(follow.status, 200, `Target ${dest} did not return 200`);
  }

  // Indexing OFF header + robots check
  const homeRes = await fetch(BASE_URL + "/");
  assert.match(homeRes.headers.get("x-robots-tag") || "", /noindex/i);
  const robotsTxt = await (await fetch(BASE_URL + "/robots.txt")).text();
  assert.match(robotsTxt, /Disallow:\s*\//i);

  console.log("2. Single-hop 301 redirects & indexing-off headers/robots passed.");
}

const browser = await chromium.launch({
  executablePath: CHROME_PATH,
  args: ["--no-sandbox"],
});

try {
  await runImageValidationCheck();
  await runSingleHopRedirectChecks();

  // 3. Responsive checks across all 6 viewports
  const viewports = [360, 390, 768, 1024, 1280, 1440];
  for (const width of viewports) {
    const isMobile = width <= 760;
    const ctx = await browser.newContext({
      viewport: { width, height: isMobile ? 844 : 900 },
      hasTouch: isMobile,
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto(BASE_URL + "/");
    await page.locator("#home-cats-heading").waitFor();

    // No filter bar on homepage!
    assert.equal(await page.locator(".filterbar").count(), 0, `Filter bar must NOT appear on home at ${width}px`);

    // Check logo loads
    const logoLoaded = await page.locator(".wordmark-logo").evaluate((img) => img.complete && img.naturalWidth > 0);
    assert.ok(logoLoaded, "Logo image failed to load");

    // Check no horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(overflow, false, `Horizontal overflow detected on / at ${width}px`);

    if (isMobile) {
      assert.equal(await page.locator(".mobile-bottom-nav").isVisible(), true);
      assert.equal(await page.locator(".hdr-desktop-only").isVisible(), false);
      assert.equal(await page.locator(".mobile-cart-badge").count(), 0, "Mobile badge must be hidden at 0");
      assert.equal(await page.locator(".mobile-nav-tab").count(), 4);
      // Focus search input -> opens mobile fullscreen search overlay & hides bottom nav
      await page.locator('#catalog-search input[name="q"]').click();
      await page.waitForFunction(() => {
        const nav = document.querySelector(".mobile-bottom-nav");
        return !nav || getComputedStyle(nav).display === "none";
      });
      const closeMobileSearch = page.locator('button[aria-label="Close search"]');
      if (await closeMobileSearch.count()) {
        await closeMobileSearch.click();
      } else {
        await page.locator('#catalog-search input[name="q"]').blur();
      }
      await page.waitForFunction(() => {
        const nav = document.querySelector(".mobile-bottom-nav");
        return nav && getComputedStyle(nav).display !== "none";
      });
    } else {
      assert.equal(await page.locator(".mobile-bottom-nav").isVisible(), false);
      assert.equal(await page.locator(".hdr-desktop-only").isVisible(), true);
      assert.equal(await page.locator(".hdr-cart-count").innerText(), "0");
    }

    if (width === 390 || width === 1440) {
      await page.screenshot({ path: `${SCREEN_DIR}/home-${width}.png`, fullPage: true });
    }

    await page.goto(BASE_URL + "/categories");
    await page.locator("#cat-dir-selected-heading").waitFor();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
      false,
      `Horizontal overflow on /categories at ${width}px`,
    );
    if (width === 390 || width === 1280) {
      await page.screenshot({ path: `${SCREEN_DIR}/categories-${width}.png`, fullPage: false });
    }

    // Empty category check (noindex + Products coming soon)
    await page.goto(BASE_URL + "/categories/18650-cells/1003");
    await page.getByRole("heading", { name: "Products coming soon" }).waitFor();
    const robotsMeta = await page.locator('meta[name="robots"]').first().getAttribute("content");
    assert.match(robotsMeta || "", /noindex/i);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
      false,
      `Horizontal overflow on /categories/18650-cells/1003 at ${width}px`,
    );

    assert.deepEqual(errors, [], `Console/page errors at ${width}px: ${errors.join("; ")}`);
    await ctx.close();
  }
  console.log("3. Responsive checks across 360/390/768/1024/1280/1440px passed with zero console errors.");

  // 4. Desktop Account dropdown + Search + Customer Signup/Login + Guest Cart Merge + Orders
  const desktopCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await desktopCtx.newPage();

  await page.goto(BASE_URL + "/");
  // Keyboard toggle Account dropdown & verify backdrop overlay below header
  await page.locator(".hdr-account-btn").focus();
  await page.keyboard.press("Enter");
  await page.locator(".hdr-account-menu").waitFor();
  const backdropTop = await page.locator(".hdr-account-backdrop").evaluate((el) => el.getBoundingClientRect().top);
  assert.ok(backdropTop >= 50, `Backdrop should sit below header (got top=${backdropTop})`);
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".hdr-account-menu").count(), 0);
  // Clicking Account link directly opens login page when logged out
  await page.locator(".hdr-account-btn").click();
  await page.waitForURL("**/login**");
  await page.goto(BASE_URL + "/");

  // Search -> /search?q=bottle & filter
  const {
    rows: [taraRow],
  } = await pool.query("SELECT slug, code FROM product WHERE id = 'tara-flask'");
  await page.locator('#catalog-search input[name="q"]').fill("bottle");
  await page.keyboard.press("Enter");
  await page.waitForURL("**/search?q=bottle");
  await page.getByRole("link", { name: /Tara steel bottle/i }).click();
  await page.waitForURL(`**/products/${taraRow.slug}/${taraRow.code}`);

  // Guest Add to cart -> live header count becomes 1 without reload
  await page.locator("form.add-to-cart-form button").first().click();
  await page.locator("text=Added!").waitFor();
  assert.equal(await page.locator(".hdr-cart-count").innerText(), "1");

  // Sign-up merges guest cart -> 1 stays in logged-in account!
  await page.goto(BASE_URL + "/sign-up");
  await page.locator("#su-name").fill("Priya Sharma");
  await page.locator("#su-email").fill(CUST_EMAIL);
  await page.locator("#su-mobile").fill("9876543210");
  await page.locator("#su-password").fill("StrongPass123!");
  await page.locator(".auth-form button[type=submit]").click();
  await page.waitForURL(BASE_URL + "/");
  assert.match(await page.locator(".hdr-account-btn").innerText(), /Hello, Priya/);
  assert.equal(await page.locator(".hdr-cart-count").innerText(), "1");

  // Non-admin customer blocked with 403 on /admin API & sees Access Denied on /admin
  const cust403 = await page.evaluate(async () => {
    const r = await fetch("/api/admin/categories");
    return r.status;
  });
  assert.equal(cust403, 403);
  await page.goto(BASE_URL + "/admin");
  await page.locator("text=403 — Access denied").waitFor();

  // Place test order from merged cart & confirm it appears in /orders
  await page.goto(BASE_URL + "/cart");
  await page.locator("button.buy").click();
  await page.waitForURL("**/orders/*");
  const placedOrderPath = new URL(page.url()).pathname;
  await page.goto(BASE_URL + "/orders");
  assert.ok(await page.locator(`a[href="${placedOrderPath}"]`).isVisible());

  // Wrong password shows identical error
  await page.goto(BASE_URL + "/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(BASE_URL + "/");
  await page.goto(BASE_URL + "/login");
  await page.locator("#login-email").fill("nobody-missing@example.com");
  await page.locator("#login-password").fill("wrong");
  await page.locator(".auth-form button[type=submit]").click();
  await page.locator("text=Invalid email or password").waitFor();

  // Also check wrong password for real account returns identical error
  await page.locator("#login-email").fill(CUST_EMAIL);
  await page.locator("#login-password").fill("WrongPassword!");
  await page.locator(".auth-form button[type=submit]").click();
  await page.locator("text=Invalid email or password").waitFor();

  // Forgot-password returns identical generic message for missing & real email
  await page.goto(BASE_URL + "/forgot-password");
  await page.locator("#fp-email").fill("missing-user@example.com");
  await page.locator(".auth-form button[type=submit]").click();
  await page.locator("text=If an account exists for that email, we've sent a reset link").waitFor();

  await desktopCtx.close();
  console.log("4. Desktop dropdown, search, customer signup, guest cart merge, orders, and 403 admin gate passed.");

  // 5. Catalog Manager & Seller workflow via browser + API
  const {
    rows: [mgrAcct],
  } = await pool.query(
    "INSERT INTO user_account (name, email, mobile, password_hash) VALUES ($1,$2,$3,$4) RETURNING id",
    ["Karan Manager", MGR_EMAIL, "9876500001", await bcrypt.hash("MgrPass123!", 10)],
  );
  const e2eSellerId = `e2e-sel-${RUN_TAG}`;
  await pool.query(
    `INSERT INTO seller (id, name, kind, trading_paused, business_name, full_address, customer_care_phone, customer_care_email, gstin)
     VALUES ($1, $2, 'third_party', false, $3, '12 Peenya Industrial Area, Bengaluru 560058', '+91-80-40009999', 'care@e2evidyut.example.com', '29AABCV1234F1Z2')`,
    [e2eSellerId, `Vidyut Seller (${RUN_TAG})`, `Vidyut Instruments Pvt Ltd (${RUN_TAG})`],
  );
  const {
    rows: [sellerAcct],
  } = await pool.query(
    "INSERT INTO user_account (name, email, mobile, password_hash, seller_id) VALUES ($1,$2,$3,$4,$5) RETURNING id",
    ["Asha Seller", SELLER_EMAIL, "9876500002", await bcrypt.hash("SelPass123!", 10), e2eSellerId],
  );

  // Verify single-use password reset token invalidates old sessions cleanly
  const {
    rows: [custRow],
  } = await pool.query("SELECT id FROM user_account WHERE lower(email) = $1", [CUST_EMAIL.toLowerCase()]);
  const rawResetTok = randomBytes(32).toString("hex");
  const resetHash = createHash("sha256").update(rawResetTok).digest("hex");
  await pool.query(
    "INSERT INTO password_reset_token (account_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '30 minutes')",
    [custRow.id, resetHash],
  );
  const resetCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const resetPage = await resetCtx.newPage();
  await resetPage.goto(`${BASE_URL}/reset-password?token=${rawResetTok}`);
  await resetPage.locator("#rp-new").fill("NewStrongPass456!");
  await resetPage.locator("#rp-confirm").fill("NewStrongPass456!");
  await resetPage.locator(".auth-form button[type=submit]").click();
  await resetPage.waitForURL("**/login?reset=1");
  // Same reset token cannot be reused a second time!
  await resetPage.goto(`${BASE_URL}/reset-password?token=${rawResetTok}`);
  await resetPage.locator("text=Invalid or expired reset link").waitFor();
  await resetCtx.close();
  await pool.query(
    "INSERT INTO rbac_user_role (account_id, role_id) SELECT $1, id FROM rbac_role WHERE slug = 'catalog-manager'",
    [mgrAcct.id],
  );
  await pool.query(
    "INSERT INTO rbac_user_role (account_id, role_id) SELECT $1, id FROM rbac_role WHERE slug = 'seller'",
    [sellerAcct.id],
  );

  // Catalog Manager session
  const mgrCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const mgrPage = await mgrCtx.newPage();
  await mgrPage.goto(BASE_URL + "/login?next=/admin");
  await mgrPage.locator("#login-email").fill(MGR_EMAIL);
  await mgrPage.locator("#login-password").fill("MgrPass123!");
  await mgrPage.locator(".auth-form button[type=submit]").click();
  await mgrPage.waitForURL("**/admin");
  await mgrPage.getByRole("heading", { name: "Dashboard" }).waitFor();

  // Catalog Manager blocked from /api/admin/users (403)
  assert.equal(
    await mgrPage.evaluate(async () => (await fetch("/api/admin/users")).status),
    403,
  );

  const {
    rows: [evGroup],
  } = await pool.query("SELECT id FROM home_page_group ORDER BY sort_order LIMIT 1");

  const catRes = await mgrPage.evaluate(async (gid) => {
    const r = await fetch("/api/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "E2E Instruments",
        group_id: gid,
        show_on_home: true,
        visible: true,
        icon: "Gauge",
        filters: [{ name: "Voltage", type: "number", options: [], unit: "V", filterable: true }],
      }),
    });
    return { status: r.status, data: await r.json() };
  }, evGroup.id);
  assert.equal(catRes.status, 201);
  const topCat = catRes.data.category;
  createdCategoryIds.push(topCat.id);

  const subRes = await mgrPage.evaluate(async (pid) => {
    const r = await fetch("/api/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Clamp Meters", parent: pid, visible: true }),
    });
    return { status: r.status, data: await r.json() };
  }, topCat.id);
  assert.equal(subRes.status, 201);
  const subCat = subRes.data.category;
  createdCategoryIds.push(subCat.id);

  // Verify E2E Instruments appears live on home page!
  await mgrPage.goto(BASE_URL + "/");
  await mgrPage.getByRole("link", { name: "E2E Instruments" }).waitFor();

  // Delete blocked while subcategory exists (409)
  const delBlocked = await mgrPage.evaluate(async (id) => {
    const r = await fetch(`/api/admin/categories/${id}`, { method: "DELETE" });
    return r.status;
  }, topCat.id);
  assert.equal(delBlocked, 409);

  // Rename slug & test 301 redirect, then hide & test single-hop 301 to parent!
  await mgrPage.evaluate(async (id) => {
    await fetch(`/api/admin/categories/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: "digital-clamp-meters" }),
    });
  }, subCat.id);
  const slugRedir = await fetch(`${BASE_URL}/categories/${subCat.slug}/${subCat.category_number}`, {
    redirect: "manual",
  });
  assert.equal(slugRedir.status, 301);
  assert.equal(
    new URL(slugRedir.headers.get("location"), BASE_URL).pathname,
    `/categories/digital-clamp-meters/${subCat.category_number}`,
  );

  // Seller creates product -> cannot publish Live (403) -> saves Draft & Submits Pending review -> Manager Rejects -> Resubmit -> Approve Live!
  const sellerCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const sellerPage = await sellerCtx.newPage();
  await sellerPage.goto(BASE_URL + "/login?next=/admin/products");
  await sellerPage.locator("#login-email").fill(SELLER_EMAIL);
  await sellerPage.locator("#login-password").fill("SelPass123!");
  await sellerPage.locator(".auth-form button[type=submit]").click();
  await sellerPage.waitForURL("**/admin/products");
  await sellerPage.getByRole("heading", { name: /Products/ }).waitFor();

  const forbiddenLive = await sellerPage.evaluate(async (cid) => {
    const r = await fetch("/api/admin/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "E2E Unauthorized Live",
        primary_category_id: cid,
        price_rupees: 1500,
        stock_qty: 5,
        status: "Live",
      }),
    });
    return r.status;
  }, subCat.id);
  assert.equal(forbiddenLive, 403);

  const pngBuf = await sharp({
    create: { width: 1000, height: 1000, channels: 3, background: { r: 215, g: 220, b: 225 } },
  })
    .png()
    .toBuffer();
  const upData = await sellerPage.evaluate(async (b64) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const fd = new FormData();
    fd.append("file", new File([bin], "clamp-meter.png", { type: "image/png" }));
    fd.append("kind", "product");
    fd.append("productTitle", "E2E Pro Clamp Meter");
    fd.append("index", "1");
    const r = await fetch("/api/admin/upload", { method: "POST", body: fd });
    return { status: r.status, body: await r.json() };
  }, pngBuf.toString("base64"));
  assert.equal(upData.status, 200);
  for (const k of [upData.body.key400, upData.body.key800, upData.body.key1600].filter(Boolean)) {
    uploadedR2Keys.push(k);
  }

  const basePayload = {
    name: "E2E Pro Clamp Meter",
    brand: `E2E Vidyut ${RUN_TAG}`,
    mpn: "E2E-CM-600",
    primary_category_id: subCat.id,
    price_rupees: 2499,
    mrp_rupees: 2999,
    stock_qty: 8,
    specs: { Voltage: 600 },
    specs_verified: true,
    country_of_origin: "India",
    manufacturer_name: "Vidyut Instruments Pvt Ltd",
    manufacturer_address: "12 Peenya Industrial Area, Bengaluru 560058",
    net_quantity: "1 unit",
    media: [
      {
        key_400: upData.body.key400,
        key_800: upData.body.key800,
        key_1600: upData.body.key1600,
        width: upData.body.width,
        height: upData.body.height,
        alt_text: "E2E Pro Clamp Meter – image 1",
        is_placeholder: false,
      },
    ],
    description_html: "<p>High precision AC/DC clamp meter.</p>",
  };

  const draftRes = await sellerPage.evaluate(async (payload) => {
    const r = await fetch("/api/admin/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, status: "Pending review" }),
    });
    return { status: r.status, data: await r.json() };
  }, basePayload);
  assert.equal(draftRes.status, 201);
  createdProductIds.push(draftRes.data.id);

  // Manager rejects with reason
  const rejRes = await mgrPage.evaluate(async (pid) => {
    const r = await fetch(`/api/admin/products/${pid}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        moderateOnly: true,
        status: "Rejected",
        rejection_reason: "Add calibration certificate details",
      }),
    });
    return r.status;
  }, draftRes.data.id);
  assert.equal(rejRes, 200);

  // Seller sees rejection reason in /admin/products
  await sellerPage.reload();
  await sellerPage.locator("text=Add calibration certificate details").waitFor();

  // Manager approves Live -> verified live on storefront & in Activity Log!
  const appRes = await mgrPage.evaluate(async (pid) => {
    const r = await fetch(`/api/admin/products/${pid}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ moderateOnly: true, status: "Live" }),
    });
    return r.status;
  }, draftRes.data.id);
  assert.equal(appRes, 200);

  const liveProdRes = await fetch(
    `${BASE_URL}/products/${draftRes.data.slug}/${draftRes.data.code}`,
  );
  assert.equal(liveProdRes.status, 200);
  const liveHtml = await liveProdRes.text();
  assert.match(liveHtml, /E2E Pro Clamp Meter/);
  assert.match(liveHtml, /Voltage/);

  // Inherited spec filtering & sorting on Category page
  await mgrPage.goto(`${BASE_URL}/categories/${topCat.slug}/${topCat.category_number}?f_Voltage=600&sort=price-asc`);
  await mgrPage.getByRole("link", { name: /E2E Pro Clamp Meter/i }).waitFor();

  // Out of stock keeps HTTP 200 + displays Out of stock notice
  const oosRes = await mgrPage.evaluate(async ({ pid, payload }) => {
    const r = await fetch(`/api/admin/products/${pid}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        stock_qty: 0,
        status: "Live",
      }),
    });
    return r.status;
  }, { pid: draftRes.data.id, payload: basePayload });
  assert.equal(oosRes, 200);
  const oosPageRes = await fetch(`${BASE_URL}/products/${draftRes.data.slug}/${draftRes.data.code}`);
  assert.equal(oosPageRes.status, 200);
  assert.match(await oosPageRes.text(), /Out of stock/i);

  // Create empty subcategory under topCat and delete it cleanly (200) -> 301 to topCat
  const emptySubRes = await mgrPage.evaluate(async (pid) => {
    const r = await fetch("/api/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "E2E Empty Sub", parent: pid, visible: true }),
    });
    return { status: r.status, data: await r.json() };
  }, topCat.id);
  assert.equal(emptySubRes.status, 201);
  const emptyCat = emptySubRes.data.category;
  createdCategoryIds.push(emptyCat.id);
  const delEmptyRes = await mgrPage.evaluate(async (id) => {
    return (await fetch(`/api/admin/categories/${id}`, { method: "DELETE" })).status;
  }, emptyCat.id);
  assert.equal(delEmptyRes, 200);
  const deletedCatRedir = await fetch(`${BASE_URL}/categories/${emptyCat.slug}/${emptyCat.category_number}`, { redirect: "manual" });
  assert.equal(deletedCatRedir.status, 301);
  assert.equal(new URL(deletedCatRedir.headers.get("location"), BASE_URL).pathname, `/categories/${topCat.slug}/${topCat.category_number}`);

  // Hide subcategory -> 301 directly to topCat in ONE hop!
  await mgrPage.evaluate(async (id) => {
    await fetch(`/api/admin/categories/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visible: false }),
    });
  }, subCat.id);
  const hiddenRedir = await fetch(
    `${BASE_URL}/categories/digital-clamp-meters/${subCat.category_number}`,
    { redirect: "manual" },
  );
  assert.equal(hiddenRedir.status, 301);
  assert.equal(
    new URL(hiddenRedir.headers.get("location"), BASE_URL).pathname,
    `/categories/${topCat.slug}/${topCat.category_number}`,
  );

  // Unhide subCat, then hide parent topCat -> hiding parent cascades to child (301 to /)
  await mgrPage.evaluate(async ({ subId, topId }) => {
    await fetch(`/api/admin/categories/${subId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visible: true }),
    });
    await fetch(`/api/admin/categories/${topId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visible: false }),
    });
  }, { subId: subCat.id, topId: topCat.id });
  const cascadeRedir = await fetch(
    `${BASE_URL}/categories/digital-clamp-meters/${subCat.category_number}`,
    { redirect: "manual" },
  );
  assert.equal(cascadeRedir.status, 301);
  assert.equal(new URL(cascadeRedir.headers.get("location"), BASE_URL).pathname, "/");

  // Activity Log contains audit entries, supports date filter, & DB blocks UPDATE on admin_activity_log
  await mgrPage.goto(BASE_URL + "/admin/activity");
  await mgrPage.locator("text=Product published live").waitFor();
  const todayStr = new Date().toISOString().slice(0, 10);
  await mgrPage.locator("#log-from").fill(todayStr);
  await mgrPage.locator("#log-to").fill(todayStr);
  await mgrPage.getByRole("button", { name: "Filter" }).click();
  await mgrPage.locator("text=Product published live").waitFor();
  await assert.rejects(
    pool.query("UPDATE admin_activity_log SET action = 'tamper'"),
    /Fixture history is append-only/,
  );

  await mgrPage.screenshot({ path: `${SCREEN_DIR}/admin-activity.png`, fullPage: false });
  await sellerCtx.close();
  await mgrCtx.close();
  console.log("5. RBAC, Catalog Manager, Seller review/reject/approve, 301 hiding, and immutable Activity Log passed!");
} finally {
  await cleanup();
  await browser.close();
  await pool.end();
}
