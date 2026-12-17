import { existsSync } from "node:fs";

let envLoaded = false;
export function loadEnvLocal() {
  if (envLoaded) return;
  envLoaded = true;
  if (typeof process !== "undefined" && existsSync(".env.local")) {
    try {
      process.loadEnvFile(".env.local");
    } catch {
      // Ignore if env variables were already injected by the host runtime.
    }
  }
}

export const SITE_LOGO_PATH = "/logo.svg";

export function getSiteName() {
  loadEnvLocal();
  const raw = (process.env.SITE_NAME || "FolioSupply").trim();
  return raw || "FolioSupply";
}

export function getSiteUrl() {
  loadEnvLocal();
  const raw =
    process.env.SITE_URL ||
    process.env.STOREFRONT_ORIGIN ||
    "http://localhost:3000";
  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol)) {
    throw Error("SITE_URL must be an HTTP(S) origin.");
  }
  return url.origin;
}

export function isIndexingEnabled() {
  loadEnvLocal();
  return process.env.ALLOW_INDEXING === "true";
}

export function getImageBaseUrl() {
  loadEnvLocal();
  const raw = (process.env.IMAGE_BASE_URL || "").trim();
  return raw ? raw.replace(/\/+$/, "") : "";
}

export function isSmtpConfigured() {
  loadEnvLocal();
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim() &&
      process.env.EMAIL_FROM?.trim(),
  );
}

export function isR2Configured() {
  loadEnvLocal();
  return Boolean(
    process.env.R2_ACCOUNT_ID?.trim() &&
      process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim() &&
      process.env.R2_BUCKET?.trim() &&
      process.env.IMAGE_BASE_URL?.trim(),
  );
}
