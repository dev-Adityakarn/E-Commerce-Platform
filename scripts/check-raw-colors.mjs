import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const APP_DIR = path.join(ROOT, "app");

// Excluded paths: token file itself, admin portal styles, dev-only preview, staff work portal, vector artwork
const EXCLUDED_PREFIXES = [
  path.join(APP_DIR, "tokens.css"),
  path.join(APP_DIR, "admin"),
  path.join(APP_DIR, "design-preview"),
  path.join(APP_DIR, "work"),
  path.join(APP_DIR, "icon.svg"),
];

const RAW_COLOR_RE =
  /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|\brgba?\(\s*[^)]+\)|\bhsla?\(\s*[^)]+\)/g;

function walk(dir) {
  const results = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (EXCLUDED_PREFIXES.some((p) => full === p || full.startsWith(p + path.sep))) {
      continue;
    }
    const st = statSync(full);
    if (st.isDirectory()) {
      results.push(...walk(full));
    } else if (/\.(css|tsx|ts)$/.test(entry)) {
      results.push(full);
    }
  }
  return results;
}

function stripCssComments(lines) {
  const out = [];
  let inComment = false;
  let exemptBlock = false;
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (line.includes("@raw-color-exempt-start")) {
      exemptBlock = true;
    }
    if (line.includes("@raw-color-exempt-end")) {
      exemptBlock = false;
      out.push("");
      continue;
    }
    if (exemptBlock) {
      out.push("");
      continue;
    }
    let cleaned = "";
    let idx = 0;
    while (idx < line.length) {
      if (inComment) {
        const end = line.indexOf("*/", idx);
        if (end === -1) {
          idx = line.length;
        } else {
          inComment = false;
          idx = end + 2;
        }
      } else {
        const start = line.indexOf("/*", idx);
        if (start === -1) {
          cleaned += line.slice(idx);
          idx = line.length;
        } else {
          cleaned += line.slice(idx, start);
          inComment = true;
          idx = start + 2;
        }
      }
    }
    out.push(cleaned);
  }
  return out;
}

const files = walk(APP_DIR);
const violations = [];

for (const file of files) {
  const rel = path.relative(ROOT, file);
  const raw = readFileSync(file, "utf8");
  const lines = raw.split(/\r?\n/);

  if (file.endsWith(".css")) {
    const cleaned = stripCssComments(lines);
    for (let i = 0; i < cleaned.length; i++) {
      const line = cleaned[i];
      if (!line.trim()) continue;
      const matches = line.match(RAW_COLOR_RE);
      if (matches) {
        violations.push({ file: rel, line: i + 1, match: matches.join(", "), text: line.trim() });
      }
    }
  } else {
    // Storefront TSX/TS: inspect JSX style props / template literal colors (skip comments & url/svg data)
    let inJsxBlockComment = false;
    let inArtExempt = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.includes("@raw-color-exempt-start")) {
        inArtExempt = true;
        continue;
      }
      if (line.includes("@raw-color-exempt-end")) {
        inArtExempt = false;
        continue;
      }
      if (inArtExempt) continue;
      const trimmed = line.trim();
      if (trimmed.startsWith("//")) continue;
      if (trimmed.startsWith("/*")) inJsxBlockComment = true;
      if (inJsxBlockComment) {
        if (trimmed.includes("*/")) inJsxBlockComment = false;
        continue;
      }
      // Flag raw color literals in TS/TSX UI files (outside href #anchors)
      const noAnchors = line
        .replace(/href=\{?["'`][^"'`]*#[^"'`]*["'`]\}?/g, "")
        .replace(/#(?:[a-zA-Z_-][a-zA-Z0-9_-]*)/g, "");
      const matches = noAnchors.match(RAW_COLOR_RE);
      if (matches) {
        violations.push({ file: rel, line: i + 1, match: matches.join(", "), text: trimmed });
      }
    }
  }
}

if (violations.length > 0) {
  console.error(`Raw color lint failed (${violations.length} violation(s) outside app/tokens.css):`);
  for (const v of violations.slice(0, 60)) {
    console.error(`  ${v.file}:${v.line} -> ${v.match} (${v.text.slice(0, 90)})`);
  }
  if (violations.length > 60) {
    console.error(`  ... and ${violations.length - 60} more.`);
  }
  process.exit(1);
}

console.log(`Raw color check passed (${files.length} storefront files verified against app/tokens.css).`);
