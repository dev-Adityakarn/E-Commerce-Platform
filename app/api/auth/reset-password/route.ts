import { NextResponse } from "next/server";
import { consumePasswordResetToken } from "../../../../lib/auth.mjs";
import { assertSameOrigin } from "../../../../lib/rbac.mjs";

export async function POST(request: Request) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;

  const body = await request.json();
  const res = await consumePasswordResetToken({
    rawToken: body?.token,
    newPassword: body?.newPassword,
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json({ ok: true });
}
