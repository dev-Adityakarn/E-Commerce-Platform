export const PRODUCT_CODE_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
export const PRODUCT_CODE_LENGTH = 10;

export function parseCategoryLabel(rawInput) {
  const raw = String(rawInput || "").trim();
  const descMatches = [...raw.matchAll(/\{([^}]*)\}/g)]
    .map((m) => m[1].trim())
    .filter(Boolean);
  const name = raw.replace(/\{[^}]*\}/g, "").replace(/\s+/g, " ").trim();
  const shortDescription = descMatches.join("; ") || null;
  return { name, shortDescription };
}

export function slugifyCategoryName(name) {
  const withoutBrackets = String(name || "").replace(/\([^)]*\)/g, " ");
  const normalized = withoutBrackets
    .toLowerCase()
    .replace(/\//g, " ")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "category";
}

export function isValidProductCode(code) {
  return /^[23456789abcdefghjkmnpqrstuvwxyz]{10}$/.test(String(code || ""));
}

export function buildProductSlug({ brand = "", title = "", model = "", spec = "" }) {
  const parts = [];
  const cleanBrand = String(brand || "").trim();
  const mainLabel = String(model || title || "").trim();
  if (cleanBrand) parts.push(cleanBrand);
  if (mainLabel) {
    if (
      cleanBrand &&
      mainLabel.toLowerCase().startsWith(cleanBrand.toLowerCase() + " ")
    ) {
      if (!parts.length) parts.push(mainLabel);
      else parts[0] = mainLabel;
    } else {
      parts.push(mainLabel);
    }
  }
  const cleanSpec = String(spec || "").trim();
  if (cleanSpec) parts.push(cleanSpec);

  const rawSlug = parts
    .join(" ")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (!rawSlug) return "product";
  if (rawSlug.length <= 60) return rawSlug;

  const sliced = rawSlug.slice(0, 60);
  const lastHyphen = sliced.lastIndexOf("-");
  const cut = lastHyphen > 12 ? sliced.slice(0, lastHyphen) : sliced;
  return cut.replace(/-+$/g, "") || "product";
}

export function categoryCanonicalPath(slug, categoryNumber) {
  return `/categories/${slug}/${categoryNumber}`;
}

export function productCanonicalPath(slug, code) {
  return `/products/${slug}/${code}`;
}
