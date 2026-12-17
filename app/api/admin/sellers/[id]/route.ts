import { NextResponse } from "next/server";
import { updateSellerCompliance } from "../../../../../lib/admin-users.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../../lib/rbac.mjs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { actor, response } = await requireApiActor(request, [
    PERMISSIONS.MANAGE_ALL_PRODUCTS,
    PERMISSIONS.MANAGE_OWN_PRODUCTS,
    PERMISSIONS.MANAGE_USERS_ROLES,
  ]);
  if (response || !actor) return response;

  const { id } = await context.params;
  const body = await request.json();
  const res = await updateSellerCompliance(actor, id, body);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ seller: res.seller });
}
