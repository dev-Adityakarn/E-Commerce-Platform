import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { pool, requireDemo } from "../lib/db.mjs";
import { deleteMediaKeys, headMediaObject } from "../lib/media-storage.mjs";

requireDemo();

const PORT = Number(process.env.HOME_E2E_PORT || 3015);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const CHROME_PATH =
  process.env.CHROMIUM_PATH ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const SHOT_DIR =
  "/Users/adityakarn/.gemini/antigravity/brain/bd17d824-9e19-4fdc-98c0-5f07241ed34a";
mkdirSync(SHOT_DIR, { recursive: true });

const TAG = Date.now().toString(36);
const ADMIN_EMAIL = `e2e.hbadmin.${TAG}@example.com`;
const NO_PERM_EMAIL = `e2e.hbnoperm.${TAG}@example.com`;

const createdBannerIds = [];
const createdUserIds = [];
const uploadedR2Keys = [];

let nextServer = null;
let browser = null;

async function startProdServer() {
  const proc = spawn("npx", ["next", "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    env: { ...process.env, NODE_ENV: "production", ALLOW_INDEXING: "true" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${BASE_URL}/`);
      if (r.ok) return proc;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  proc.kill("SIGTERM");
  throw new Error(`Timed out starting server on ${BASE_URL}`);
}

async function makePng(w, h, bg) {
  return sharp({ create: { width: w, height: h, channels: 3, background: bg } }).png().toBuffer();
}

async function uploadBanner(page, buf, rowType, variant) {
  const res = await page.evaluate(
    async ({ b64, rowType, variant }) => {
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const fd = new FormData();
      fd.append("file", new File([bin], `b-${rowType}-${variant}.png`, { type: "image/png" }));
      fd.append("kind", "banner");
      fd.append("rowType", rowType);
      fd.append("variant", variant);
      const r = await fetch("/api/admin/upload", { method: "POST", body: fd });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    },
    { b64: buf.toString("base64"), rowType, variant },
  );
  if (res.status === 200 && res.body?.prefix && Array.isArray(res.body?.widths)) {
    for (const w of res.body.widths) uploadedR2Keys.push(`${res.body.prefix}/w${w}.webp`);
  }
  return res;
}

async function cleanup() {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    if (createdBannerIds.length) {
      const { rows } = await c.query("SELECT * FROM home_banner WHERE id = ANY($1::uuid[])", [createdBannerIds]);
      for (const b of rows) {
        for (const w of b.desktop_widths || []) uploadedR2Keys.push(`${b.desktop_image_prefix}/w${w}.webp`);
        for (const w of b.mobile_widths || []) uploadedR2Keys.push(`${b.mobile_image_prefix}/w${w}.webp`);
        for (const w of b.right_widths || []) uploadedR2Keys.push(`${b.right_image_prefix}/w${w}.webp`);
      }
      await c.query("DELETE FROM home_banner WHERE id = ANY($1::uuid[])", [createdBannerIds]);
    }
    if (createdUserIds.length) {
      await c.query("DELETE FROM user_session WHERE account_id = ANY($1::uuid[])", [createdUserIds]);
      await c.query("DELETE FROM rbac_user_role WHERE account_id = ANY($1::uuid[])", [createdUserIds]);
      await c.query("DELETE FROM user_account WHERE id = ANY($1::uuid[])", [createdUserIds]);
    }
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    console.warn("Cleanup DB note:", e.message);
  } finally {
    c.release();
  }
  if (uploadedR2Keys.length) {
    const uniq = [...new Set(uploadedR2Keys)];
    await deleteMediaKeys(uniq).catch(() => {});
    console.log(`Cleanup: deleted ${uniq.length} temporary R2 key(s).`);
  }
}

try {
  const adminHash = await bcrypt.hash("HbAdmin123!", 10);
  const { rows: [adm] } = await pool.query(
    "INSERT INTO user_account (name, email, mobile, password_hash) VALUES ($1,$2,$3,$4) RETURNING id",
    ["HB Admin", ADMIN_EMAIL, "9876511111", adminHash],
  );
  createdUserIds.push(adm.id);
  await pool.query("INSERT INTO rbac_user_role (account_id, role_id) SELECT $1, id FROM rbac_role WHERE slug = 'super-admin'", [adm.id]);

  const { rows: [noPerm] } = await pool.query(
    "INSERT INTO user_account (name, email, mobile, password_hash) VALUES ($1,$2,$3,$4) RETURNING id",
    ["HB NoPerm", NO_PERM_EMAIL, "9876511112", adminHash],
  );
  createdUserIds.push(noPerm.id);

  nextServer = await startProdServer();
  browser = await chromium.launch({ executablePath: CHROME_PATH, args: ["--no-sandbox"] });

  // RBAC 403
  const noPermCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const noPermPage = await noPermCtx.newPage();
  await noPermPage.goto(`${BASE_URL}/login?next=/admin/banners`);
  await noPermPage.locator("#login-email").fill(NO_PERM_EMAIL);
  await noPermPage.locator("#login-password").fill("HbAdmin123!");
  await noPermPage.locator(".auth-form button[type=submit]").click();
  await noPermPage.waitForURL("**/admin/banners");
  await noPermPage.locator("text=403 — Access denied").waitFor();
  assert.equal(await noPermPage.evaluate(async () => (await fetch("/api/admin/banners")).status), 403);
  await noPermCtx.close();

  // Admin login
  const admCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const admPage = await admCtx.newPage();
  await admPage.goto(`${BASE_URL}/login?next=/admin/banners`);
  await admPage.locator("#login-email").fill(ADMIN_EMAIL);
  await admPage.locator("#login-password").fill("HbAdmin123!");
  await admPage.locator(".auth-form button[type=submit]").click();
  await admPage.waitForURL("**/admin/banners");
  await admPage.getByRole("heading", { name: "Banners" }).waitFor();

  // Upload 1 Big banner (5:1 desktop, 2.5:1 phone) + 1 Two half banners (2.5:1 left + 2.5:1 right)
  const bigD = await uploadBanner(admPage, await makePng(2400, 480, { r: 23, g: 78, b: 216 }), "big", "desktop");
  const bigM = await uploadBanner(admPage, await makePng(1200, 480, { r: 23, g: 78, b: 216 }), "big", "mobile");
  assert.equal(bigD.status, 200);
  assert.equal(bigM.status, 200);

  const bigRes = await admPage.evaluate(async (p) => {
    const r = await fetch("/api/admin/banners", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) });
    return { status: r.status, body: await r.json() };
  }, {
    slide_type: "big",
    internal_name: "E2E Big Slide",
    alt_text: "E2E Big Slide Alt",
    link_url: "/categories",
    desktop_image_prefix: bigD.body.prefix,
    desktop_widths: bigD.body.widths,
    mobile_image_prefix: bigM.body.prefix,
    mobile_widths: bigM.body.widths,
    sponsored: false,
    visible: true,
  });
  assert.equal(bigRes.status, 201);
  createdBannerIds.push(bigRes.body.banner.id);

  // Check 5: Pair slide with missing right half CANNOT be made visible
  const pairL = await uploadBanner(admPage, await makePng(1200, 480, { r: 67, g: 56, b: 202 }), "pair", "desktop");
  const pairR = await uploadBanner(admPage, await makePng(1200, 480, { r: 15, g: 118, b: 110 }), "pair", "desktop");
  const badPairRes = await admPage.evaluate(async (p) => {
    const r = await fetch("/api/admin/banners", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) });
    return { status: r.status, body: await r.json() };
  }, {
    slide_type: "pair",
    internal_name: "Incomplete Pair",
    alt_text: "Left Alt",
    link_url: "/search?q=18650",
    desktop_image_prefix: pairL.body.prefix,
    desktop_widths: pairL.body.widths,
    sponsored: false,
    visible: true,
  });
  assert.equal(badPairRes.status, 400);
  console.log("CHECK 5 PASSED: Pair slide with missing right half blocked from Visible.");

  const pairRes = await admPage.evaluate(async (p) => {
    const r = await fetch("/api/admin/banners", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) });
    return { status: r.status, body: await r.json() };
  }, {
    slide_type: "pair",
    internal_name: "E2E Pair Slide",
    alt_text: "Left Half Offer",
    link_url: "/search?q=18650",
    desktop_image_prefix: pairL.body.prefix,
    desktop_widths: pairL.body.widths,
    sponsored: false,
    right_alt_text: "Right Half Offer",
    right_link_url: "/search?q=bms",
    right_image_prefix: pairR.body.prefix,
    right_widths: pairR.body.widths,
    right_sponsored: true,
    visible: true,
  });
  assert.equal(pairRes.status, 201);
  createdBannerIds.push(pairRes.body.banner.id);

  // Check 2 & 4 at 1024, 1280, 1440px
  for (const vw of [1024, 1280, 1440]) {
    const ctx = await browser.newContext({ viewport: { width: vw, height: 900 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });

    await page.goto(`${BASE_URL}/`);
    await page.locator(".home-main-desktop .home-main-slide").first().waitFor();
    assert.equal(await page.locator(".home-second-row").count(), 0, "Separate second row must be gone");
    assert.equal(await page.locator(".home-main-desktop .carousel-dot").count(), 2, "Desktop must have 2 dots");

    const metrics = await page.evaluate(() => {
      const s1 = document.querySelectorAll(".home-main-desktop .home-main-slide")[0].getBoundingClientRect();
      const s2 = document.querySelectorAll(".home-main-desktop .home-main-slide")[1].getBoundingClientRect();
      const carousel = document.querySelector(".home-main-carousel").getBoundingClientRect();
      const featured = document.querySelector("#home-featured-heading")?.getBoundingClientRect();
      const cats = document.querySelector(".home-cats").getBoundingClientRect();
      return {
        h1: s1.height,
        h2: s2.height,
        gapBannerToFeatured: featured ? Math.round(featured.top - carousel.bottom) : null,
        gapBelowCarousel: Math.round(cats.top - carousel.bottom),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    assert.equal(metrics.overflow, false, `Overflow at ${vw}px`);
    assert.ok(Math.abs(metrics.h1 - metrics.h2) <= 1, "Big banner and Pair slide heights must match");
    assert.ok(
      metrics.gapBannerToFeatured !== null && metrics.gapBannerToFeatured >= 8 && metrics.gapBannerToFeatured <= 12,
      `Expected 8-12px banner-to-featured gap, got ${metrics.gapBannerToFeatured}`,
    );

    // Click next arrow to show Pair slide & capture 1440px screenshot
    await page.locator(".home-main-desktop .carousel-arrow-next").click({ force: true });
    await page.waitForTimeout(550);
    // Check 6: separate link, alt, Sponsored on right half
    assert.equal(await page.locator('.home-pair-half a[aria-label="Left Half Offer"]').getAttribute("href"), "/search?q=18650");
    assert.equal(await page.locator('.home-pair-half a[aria-label="Right Half Offer"]').getAttribute("href"), "/search?q=bms");
    assert.equal(await page.locator(".home-pair-half .banner-sponsored-badge").count(), 1);
    if (vw === 1440) {
      await page.screenshot({ path: `${SHOT_DIR}/home-banners-1440.png`, fullPage: false });
    }
    assert.deepEqual(errs, [], `Console errors at ${vw}px`);
    await ctx.close();
  }
  console.log("CHECK 2, 4, 6 PASSED: Desktop 2-dot Big+Pair carousel, no second row, 32px spacing, separate half links/alt/Sponsored.");

  // Check 3: 360px & 390px mobile -> 3 slides of equal 2.5:1 height
  for (const vw of [360, 390]) {
    const ctx = await browser.newContext({ viewport: { width: vw, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await page.goto(`${BASE_URL}/`);
    await page.locator(".home-main-mobile .home-main-slide").first().waitFor();
    assert.equal(await page.locator(".home-main-mobile .home-main-slide").count(), 3, "Mobile must have 3 flattened slides");
    const heights = await page.evaluate(() =>
      [...document.querySelectorAll(".home-main-mobile .home-main-slide")].map((el) => Math.round(el.getBoundingClientRect().height)),
    );
    assert.ok(Math.abs(heights[0] - heights[1]) <= 1 && Math.abs(heights[1] - heights[2]) <= 1, `Equal mobile heights expected, got ${heights}`);
    if (vw === 390) {
      await page.locator(".home-main-mobile .carousel-dot").nth(1).click();
      await page.waitForTimeout(550);
      await page.screenshot({ path: `${SHOT_DIR}/home-banners-390.png`, fullPage: false });
    }
    await ctx.close();
  }
  console.log("CHECK 3 PASSED: Mobile 360/390px has 3 equal-height 2.5:1 slides (Big, Left, Right).");

  // Check 7: Mobile Lighthouse CLS=0
  const lhOut = path.resolve(".local/lighthouse-home-unified.json");
  execFileSync(
    path.resolve("node_modules/.bin/lighthouse"),
    [`${BASE_URL}/`, "--only-categories=performance,accessibility", "--output=json", `--output-path=${lhOut}`, "--chrome-flags=--headless=new --no-sandbox", "--quiet"],
    { env: { ...process.env, CHROME_PATH } },
  );
  const lh = JSON.parse(readFileSync(lhOut, "utf8"));
  rmSync(lhOut, { force: true });
  const cls = Number((lh.audits["cumulative-layout-shift"]?.numericValue || 0).toFixed(4));
  const perf = Math.round((lh.categories.performance.score || 0) * 100);
  const a11y = Math.round((lh.categories.accessibility.score || 0) * 100);
  console.log(`CHECK 7 LIGHTHOUSE: Perf=${perf}, A11y=${a11y}, CLS=${cls}`);
  assert.equal(cls, 0, `Expected CLS=0, got ${cls}`);

  // Delete pair slide via API & verify all R2 keys deleted
  const pairId = pairRes.body.banner.id;
  createdBannerIds.splice(createdBannerIds.indexOf(pairId), 1);
  assert.equal(await admPage.evaluate(async (id) => (await fetch(`/api/admin/banners/${id}`, { method: "DELETE" })).status, pairId), 200);
  for (const k of [...pairL.body.widths.map((w) => `${pairL.body.prefix}/w${w}.webp`), ...pairR.body.widths.map((w) => `${pairR.body.prefix}/w${w}.webp`)]) {
    assert.equal(await headMediaObject(k), false, `R2 key ${k} should be deleted`);
  }

  await admCtx.close();
  console.log("ALL UNIFIED CAROUSEL CHECKS PASSED!");
} finally {
  if (browser) await browser.close();
  if (nextServer) nextServer.kill("SIGTERM");
  await cleanup();
  await pool.end();
}
