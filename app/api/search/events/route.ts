import { NextResponse } from "next/server";
import { assertSameOrigin } from "../../../../lib/rbac.mjs";
import {
  recordProductView,
  recordSearchClick,
} from "../../../../lib/search-engine.mjs";

export async function POST(request: Request) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;

  const body = await request.json();
  if (body?.type === "view" && body?.productId) {
    await recordProductView(String(body.productId));
    return NextResponse.json({ ok: true });
  }
  if (body?.eventId && body?.productId) {
    await recordSearchClick(String(body.eventId), String(body.productId));
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ ok: false }, { status: 400 });
}
