import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getCurrentAccount } from "../../../lib/auth.mjs";
import { addItem, CheckoutError, removeItem, review } from "../../../lib/checkout.mjs";
import { assertSameOrigin } from "../../../lib/rbac.mjs";
import { recordProductAddToCart } from "../../../lib/search-engine.mjs";
import { owner } from "../../../lib/session";
import { getCartCountForOwner } from "../../../lib/viewer.mjs";

export async function GET() {
  const ownerHash = await owner(false);
  const [count, cart] = await Promise.all([
    getCartCountForOwner(ownerHash),
    ownerHash ? review(ownerHash) : null,
  ]);
  return NextResponse.json({ count, cart });
}

export async function POST(request: Request) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;

  const body = await request.json();
  const action = body?.action || "add";
  const offer = String(body?.offer || "").trim();
  const quantity = Math.max(1, Math.min(99, Math.floor(Number(body?.quantity || 1) || 1)));
  if (!offer) {
    return NextResponse.json({ error: "Offer is required." }, { status: 400 });
  }

  try {
    const account = await getCurrentAccount();
    if (action === "remove") {
      const ownerHash = await owner(false);
      if (ownerHash) await removeItem(ownerHash, offer);
    } else {
      const ownerHash = await owner(true);
      const res = await addItem(ownerHash, offer, account?.id || null, quantity);
      if (res?.productId) {
        await recordProductAddToCart(res.productId, quantity);
      }
    }
    const updatedHash = await owner(false);
    const count = await getCartCountForOwner(updatedHash);
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true, count });
  } catch (err) {
    if (err instanceof CheckoutError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }
}
