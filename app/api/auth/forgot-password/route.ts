import { NextResponse } from "next/server";
import { requestPasswordReset } from "../../../../lib/auth.mjs";
import { assertSameOrigin } from "../../../../lib/rbac.mjs";

export async function POST(request: Request) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;

  const body = await request.json();
  const forwarded = request.headers.get("x-forwarded-for") || "local";
  const rateKey = forwarded.split(",")[0].trim();

  const res = await requestPasswordReset({
    email: body?.email,
    rateKey,
  });
  return NextResponse.json(res);
}
