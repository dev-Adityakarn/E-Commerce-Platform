import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import {
  changeAccountPassword,
  getCurrentAccount,
  updateAccountProfile,
} from "../../../../lib/auth.mjs";
import { assertSameOrigin } from "../../../../lib/rbac.mjs";

export async function GET() {
  const account = await getCurrentAccount();
  if (!account) {
    return NextResponse.json({ account: null }, { status: 401 });
  }
  return NextResponse.json({ account });
}

export async function PATCH(request: Request) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;

  const account = await getCurrentAccount();
  if (!account) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const body = await request.json();
  if (body?.mode === "password") {
    const res = await changeAccountPassword(account.id, {
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }
    return NextResponse.json({ ok: true });
  }

  const res = await updateAccountProfile(account.id, {
    name: body?.name,
    email: body?.email,
    mobile: body?.mobile,
  });
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, account: res.user });
}
