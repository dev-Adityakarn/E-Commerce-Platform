export const PINCODE_STORAGE_KEY = "folio_pincode_v1";
export const PINCODE_EVENT_NAME = "folio:pincode";

export function isValidIndianPincode(raw: string): boolean {
  return /^[1-9][0-9]{5}$/.test(String(raw || "").trim());
}

export function sanitizePincodeInput(raw: string): string {
  return String(raw || "").replace(/\D/g, "").slice(0, 6);
}

export function readStoredPincode(): string {
  if (typeof window === "undefined") return "";
  try {
    const val = window.localStorage.getItem(PINCODE_STORAGE_KEY) || "";
    return isValidIndianPincode(val) ? val : "";
  } catch {
    return "";
  }
}

export function writeStoredPincode(next: string): string {
  const clean = next.trim();
  const valid = isValidIndianPincode(clean) ? clean : "";
  if (typeof window !== "undefined") {
    try {
      if (valid) {
        window.localStorage.setItem(PINCODE_STORAGE_KEY, valid);
      } else {
        window.localStorage.removeItem(PINCODE_STORAGE_KEY);
      }
      window.dispatchEvent(new CustomEvent(PINCODE_EVENT_NAME, { detail: { pincode: valid } }));
    } catch {
      // Ignore storage quota / private mode restrictions.
    }
  }
  return valid;
}
