import { randomUUID } from "node:crypto";
import {
  DeleteObjectsCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import sharp from "sharp";
import {
  getImageBaseUrl,
  isR2Configured,
  loadEnvLocal,
} from "./site-config.mjs";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_DATASHEET_BYTES = 10 * 1024 * 1024;
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp"]);
const PRODUCT_WIDTHS = [400, 800, 1600];

let cachedClient = null;
let cachedEndpoint = null;

function getR2Client() {
  loadEnvLocal();
  if (!isR2Configured()) {
    const err = new Error(
      "Image storage (Cloudflare R2) is not configured in environment variables.",
    );
    err.code = "R2_NOT_CONFIGURED";
    throw err;
  }
  const accountId = process.env.R2_ACCOUNT_ID.trim();
  const endpoint = `https://${accountId}.r2.cloudflarestorage.com`;
  if (cachedClient && cachedEndpoint === endpoint) {
    return cachedClient;
  }
  cachedEndpoint = endpoint;
  cachedClient = new S3Client({
    region: "auto",
    endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID.trim(),
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY.trim(),
    },
  });
  return cachedClient;
}

export function mediaUrl(keyOrPath) {
  if (!keyOrPath) return "";
  if (
    keyOrPath.startsWith("http://") ||
    keyOrPath.startsWith("https://") ||
    keyOrPath.startsWith("/")
  ) {
    return keyOrPath;
  }
  const base = getImageBaseUrl();
  const cleanKey = keyOrPath.replace(/^\/+/, "");
  return base ? `${base}/${cleanKey}` : `/${cleanKey}`;
}

export function productMediaUrls(row) {
  if (!row) return null;
  const u400 = mediaUrl(row.key_400);
  const u800 = mediaUrl(row.key_800);
  const u1600 = mediaUrl(row.key_1600);
  return {
    id: row.id,
    key_400: row.key_400,
    key_800: row.key_800,
    key_1600: row.key_1600,
    alt_text: row.alt_text || "",
    sort_order: row.sort_order ?? 0,
    width: row.width ?? null,
    height: row.height ?? null,
    is_placeholder: Boolean(row.is_placeholder),
    url400: u400,
    url800: u800,
    url1600: u1600,
    srcSet: `${u400} 400w, ${u800} 800w, ${u1600} 1600w`,
  };
}

function hasSvgSignature(buffer) {
  const head = buffer
    .subarray(0, 512)
    .toString("utf8")
    .trimStart()
    .toLowerCase();
  return head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"));
}

function sanitizeSegment(raw, fallback = "item") {
  const clean = String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return clean || fallback;
}

export async function validateRasterImage(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.byteLength === 0) {
    throw Object.assign(new Error("Uploaded file is empty."), { status: 400 });
  }
  if (buffer.byteLength > MAX_IMAGE_BYTES) {
    throw Object.assign(new Error("Image must be 5 MB or smaller."), { status: 400 });
  }
  if (hasSvgSignature(buffer)) {
    throw Object.assign(
      new Error("SVG images are not allowed. Upload a JPG, PNG, or WebP file."),
      { status: 400 },
    );
  }

  let metadata;
  try {
    metadata = await sharp(buffer, { failOn: "error" }).metadata();
  } catch {
    throw Object.assign(
      new Error("Invalid or corrupted image file. Only JPG, PNG, and WebP are accepted."),
      { status: 400 },
    );
  }

  if (!metadata.format || !ALLOWED_FORMATS.has(metadata.format)) {
    throw Object.assign(
      new Error("Unsupported image format. Only JPG, PNG, and WebP are accepted."),
      { status: 400 },
    );
  }
  if (!metadata.width || !metadata.height || metadata.width < 16 || metadata.height < 16) {
    throw Object.assign(new Error("Image dimensions are too small."), { status: 400 });
  }

  // Account for EXIF orientation 5..8 swapped dimensions
  const orientation = metadata.orientation || 1;
  const orientedWidth = orientation >= 5 ? metadata.height : metadata.width;
  const orientedHeight = orientation >= 5 ? metadata.width : metadata.height;

  return {
    ...metadata,
    orientedWidth,
    orientedHeight,
  };
}

async function encodeWebpClean(buffer, width) {
  // .rotate() applies EXIF orientation; omitting .withMetadata() strips EXIF/GPS tags.
  return sharp(buffer)
    .rotate()
    .toColorspace("srgb")
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: 82, effort: 4 })
    .toBuffer();
}

export async function uploadProductImage(
  buffer,
  { productCode = "", slug = "", index = 1 } = {},
) {
  const meta = await validateRasterImage(buffer);
  const client = getR2Client();
  const bucket = process.env.R2_BUCKET.trim();

  const safeCode = productCode ? sanitizeSegment(productCode, "draft") : "";
  const safeSlug = sanitizeSegment(slug, "product");
  const idx = Math.max(1, Math.min(99, Number(index) || 1));
  const prefix = safeCode
    ? `products/${safeCode}/${safeSlug}-${idx}`
    : `products/${randomUUID()}/img`;

  // Guarantee zero key collision if an admin reuses an image slot index after deleting an image
  let finalPrefix = prefix;
  if (safeCode && (await headMediaObject(`${prefix}-800.webp`))) {
    finalPrefix = `${prefix}-${randomUUID().slice(0, 4)}`;
  }

  const keys = {};
  await Promise.all(
    PRODUCT_WIDTHS.map(async (w) => {
      const encoded = await encodeWebpClean(buffer, w);
      const key = safeCode ? `${finalPrefix}-${w}.webp` : `${finalPrefix}/w${w}.webp`;
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: encoded,
          ContentType: "image/webp",
          CacheControl: "public, max-age=31536000, immutable",
        }),
      );
      keys[w] = key;
    }),
  );

  const minSide = Math.min(meta.orientedWidth, meta.orientedHeight);
  return {
    key400: keys[400],
    key800: keys[800],
    key1600: keys[1600],
    url400: mediaUrl(keys[400]),
    url800: mediaUrl(keys[800]),
    url1600: mediaUrl(keys[1600]),
    width: meta.orientedWidth,
    height: meta.orientedHeight,
    minSide,
    lowResWarning: minSide < 1000,
  };
}

export async function uploadDescriptionImage(
  buffer,
  { productCode = "", slug = "" } = {},
) {
  const meta = await validateRasterImage(buffer);
  const client = getR2Client();
  const bucket = process.env.R2_BUCKET.trim();
  const folder = productCode ? `products/${sanitizeSegment(productCode, "draft")}` : "products/desc";
  const baseName = `${sanitizeSegment(slug, "desc")}-${randomUUID().slice(0, 8)}`;
  const key = `${folder}/${baseName}-800.webp`;
  const encoded = await encodeWebpClean(buffer, 1200);
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: encoded,
      ContentType: "image/webp",
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  return {
    key,
    url: mediaUrl(key),
    width: meta.orientedWidth,
    height: meta.orientedHeight,
  };
}

export async function uploadProductDatasheetPdf(
  buffer,
  { productCode = "", slug = "", originalName = "datasheet.pdf" } = {},
) {
  if (!Buffer.isBuffer(buffer) || buffer.byteLength === 0) {
    throw Object.assign(new Error("Uploaded PDF file is empty."), { status: 400 });
  }
  if (buffer.byteLength > MAX_DATASHEET_BYTES) {
    throw Object.assign(new Error("Datasheet PDF must be 10 MB or smaller."), {
      status: 400,
    });
  }
  const head = buffer.subarray(0, 16).toString("latin1");
  if (!head.includes("%PDF-")) {
    throw Object.assign(
      new Error("Invalid file format. Only genuine PDF documents are accepted."),
      { status: 400 },
    );
  }

  const client = getR2Client();
  const bucket = process.env.R2_BUCKET.trim();
  const safeCode = productCode ? sanitizeSegment(productCode, randomUUID().slice(0, 10)) : randomUUID().slice(0, 10);
  const safeSlug = sanitizeSegment(slug, "product");
  const key = `datasheets/${safeCode}/${safeSlug}-${randomUUID().slice(0, 4)}-datasheet.pdf`;

  const cleanFileName = String(originalName || "datasheet.pdf")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .slice(0, 120);

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: buffer,
      ContentType: "application/pdf",
      ContentDisposition: `inline; filename="${cleanFileName || "datasheet.pdf"}"`,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );

  return {
    key,
    url: mediaUrl(key),
    name: cleanFileName || `${safeSlug}-datasheet.pdf`,
    bytes: buffer.byteLength,
  };
}

const BANNER_WIDTHS = [800, 1200, 1600, 2400];

export async function uploadBannerImage(
  buffer,
  { rowType = "main", variant = "desktop" } = {},
) {
  const meta = await validateRasterImage(buffer);
  const w = meta.orientedWidth;
  const h = meta.orientedHeight;

  let expectedRatio = 5;
  let ratioLabel = "5:1";
  let exampleSize = "2400×480";
  let minWidth = 1600;
  let targetDesc = "Main carousel desktop images";

  if ((rowType === "main" || rowType === "big") && variant === "mobile") {
    expectedRatio = 2.5;
    ratioLabel = "2.5:1";
    exampleSize = "1200×480";
    minWidth = 800;
    targetDesc = "Big banner phone images";
  } else if (rowType === "pair" || rowType === "second") {
    expectedRatio = 2.5;
    ratioLabel = "2.5:1";
    exampleSize = "1200×480";
    minWidth = 800;
    targetDesc = "Half-banner images";
  }

  if (w < minWidth) {
    throw Object.assign(
      new Error(
        `This image is ${w}×${h}. ${targetDesc} must be at least ${minWidth}px wide (for example ${exampleSize}).`,
      ),
      { status: 400 },
    );
  }

  const actualRatio = w / h;
  const diff = Math.abs(actualRatio - expectedRatio) / expectedRatio;
  if (diff > 0.02) {
    throw Object.assign(
      new Error(
        `This image is ${w}×${h}. ${targetDesc} must be ${ratioLabel}, for example ${exampleSize}.`,
      ),
      { status: 400 },
    );
  }

  const widths = BANNER_WIDTHS.filter((tw) => tw <= w);
  if (!widths.length) widths.push(w);

  const client = getR2Client();
  const bucket = process.env.R2_BUCKET.trim();
  const prefix = `banners/${randomUUID()}`;

  await Promise.all(
    widths.map(async (tw) => {
      const encoded = await sharp(buffer, { failOn: "error" })
        .rotate()
        .resize({ width: tw, withoutEnlargement: true })
        .webp({ quality: 85, effort: 4 })
        .toBuffer();
      const key = `${prefix}/w${tw}.webp`;
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: encoded,
          ContentType: "image/webp",
          CacheControl: "public, max-age=31536000, immutable",
        }),
      );
    }),
  );

  return {
    prefix,
    widths,
    width: w,
    height: h,
    previewUrl: mediaUrl(`${prefix}/w${widths[0]}.webp`),
  };
}

export async function uploadCategoryIconImage(buffer) {
  await validateRasterImage(buffer);
  const client = getR2Client();
  const bucket = process.env.R2_BUCKET.trim();
  const assetId = randomUUID();
  const key = `categories/${assetId}/icon.webp`;
  const encoded = await sharp(buffer)
    .rotate()
    .toColorspace("srgb")
    .resize({ width: 400, height: 400, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 84, effort: 4 })
    .toBuffer();

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: encoded,
      ContentType: "image/webp",
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );

  return { key, url: mediaUrl(key) };
}

export async function uploadBrandLogoImage(buffer) {
  await validateRasterImage(buffer);
  const client = getR2Client();
  const bucket = process.env.R2_BUCKET.trim();
  const assetId = randomUUID();
  const key = `brands/${assetId}/logo.webp`;
  const encoded = await sharp(buffer)
    .rotate()
    .toColorspace("srgb")
    .resize({ width: 400, height: 240, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 84, effort: 4 })
    .toBuffer();

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: encoded,
      ContentType: "image/webp",
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );

  return { key, url: mediaUrl(key) };
}

export async function deleteMediaKeys(keys) {
  const unique = [
    ...new Set(
      (keys || [])
        .filter((k) => typeof k === "string" && k.trim() !== "" && !k.startsWith("/"))
        .map((k) => k.replace(/^\/+/, "")),
    ),
  ];
  if (!unique.length || !isR2Configured()) return { deleted: 0 };

  const client = getR2Client();
  const bucket = process.env.R2_BUCKET.trim();
  for (let i = 0; i < unique.length; i += 1000) {
    const batch = unique.slice(i, i + 1000);
    const res = await client.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: {
          Objects: batch.map((Key) => ({ Key })),
          Quiet: false,
        },
      }),
    );
    if (Array.isArray(res.Errors) && res.Errors.length > 0) {
      const msg = res.Errors.map((e) => `${e.Key}: ${e.Message || e.Code}`).join("; ");
      throw new Error(`Failed to delete R2 object(s): ${msg}`);
    }
  }
  return { deleted: unique.length };
}

export async function headMediaObject(key) {
  if (!isR2Configured()) return false;
  const client = getR2Client();
  const bucket = process.env.R2_BUCKET.trim();
  try {
    await client.send(
      new HeadObjectCommand({
        Bucket: bucket,
        Key: key.replace(/^\/+/, ""),
      }),
    );
    return true;
  } catch {
    return false;
  }
}
