import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { authenticateAccount } from "../../../../lib/auth.mjs";
import { assertSameOrigin } from "../../../../lib/rbac.mjs";
import { guestOwner } from "../../../../lib/session";

export async function POST(request: Request) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;

  const body = await request.json();
  const forwarded = request.headers.get("x-forwarded-for") || "local";
  const rateKey = forwarded.split(",")[0].trim();
  const guest = await guestOwner(false);

  const res = await authenticateAccount({
    email: body?.email,
    password: body?.password,
    guestOwnerHash: guest,
    rateKey,
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, user: res.user });
}
