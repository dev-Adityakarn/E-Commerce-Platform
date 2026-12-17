import { cookies } from "next/headers";
import {
  randomBytes,
  createHash,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { readFileSync } from "node:fs";
import { accountCartOwner, getCurrentAccount } from "./auth.mjs";
const key = () =>
  process.env.CART_SESSION_SECRET ||
  readFileSync(".local/cart-session-key", "utf8");
const sign = (token: string) =>
  createHmac("sha256", key())
    .update("cart-session-v1:" + token)
    .digest("hex");

export async function guestOwner(create = false) {
  const jar = await cookies();
  const raw = jar.get("folio_cart")?.value || "";
  let [token, signature] = raw.split(".");
  if (
    !/^[a-f0-9]{64}$/.test(token) ||
    !/^[a-f0-9]{64}$/.test(signature || "") ||
    !timingSafeEqual(Buffer.from(signature), Buffer.from(sign(token)))
  ) {
    if (!create) return null;
    token = randomBytes(32).toString("hex");
    jar.set("folio_cart", token + "." + sign(token), {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.COOKIE_HTTPS === "true",
      path: "/",
      maxAge: 30 * 86400,
    });
  }
  return createHash("sha256").update(token).digest("hex");
}

export async function owner(create = false) {
  const account = await getCurrentAccount();
  if (account) {
    return accountCartOwner(account.id);
  }
  return guestOwner(create);
}
