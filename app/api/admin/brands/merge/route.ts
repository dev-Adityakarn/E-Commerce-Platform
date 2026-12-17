import { NextResponse } from "next/server";
import { mergeBrands } from "../../../../../lib/admin-brands.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../../lib/rbac.mjs";

export async function POST(request: Request) {
  const { actor, response } = await requireApiActor(request, [PERMISSIONS.MANAGE_BRANDS]);
  if (response || !actor) return response;

  const body = await request.json();
  const res = await mergeBrands(actor, body?.sourceId, body?.targetId);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json(res);
}
