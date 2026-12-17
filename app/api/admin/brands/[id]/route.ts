import { NextResponse } from "next/server";
import { deleteBrand, updateBrand } from "../../../../../lib/admin-brands.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../../lib/rbac.mjs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { actor, response } = await requireApiActor(request, [PERMISSIONS.MANAGE_BRANDS]);
  if (response || !actor) return response;

  const { id } = await context.params;
  const body = await request.json();
  const res = await updateBrand(actor, id, body);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json({ brand: res.brand });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { actor, response } = await requireApiActor(request, [PERMISSIONS.MANAGE_BRANDS]);
  if (response || !actor) return response;

  const { id } = await context.params;
  const res = await deleteBrand(actor, id);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json({ ok: true });
}
