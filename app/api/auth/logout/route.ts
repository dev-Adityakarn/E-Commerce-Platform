import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { logoutCurrentSession } from "../../../../lib/auth.mjs";
import { assertSameOrigin } from "../../../../lib/rbac.mjs";

export async function POST(request: Request) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;

  await logoutCurrentSession();
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}
