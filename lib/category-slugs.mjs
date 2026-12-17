import { randomInt } from "node:crypto";
import {
  PRODUCT_CODE_ALPHABET,
  PRODUCT_CODE_LENGTH,
  parseCategoryLabel,
  slugifyCategoryName,
  isValidProductCode,
  buildProductSlug,
  categoryCanonicalPath,
  productCanonicalPath,
} from "./slug-utils.mjs";

export {
  PRODUCT_CODE_ALPHABET,
  PRODUCT_CODE_LENGTH,
  parseCategoryLabel,
  slugifyCategoryName,
  isValidProductCode,
  buildProductSlug,
  categoryCanonicalPath,
  productCanonicalPath,
};

export function generateProductCode(length = PRODUCT_CODE_LENGTH) {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += PRODUCT_CODE_ALPHABET[randomInt(0, PRODUCT_CODE_ALPHABET.length)];
  }
  return out;
}
