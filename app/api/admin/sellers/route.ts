import { NextResponse } from "next/server";
import { listSellersForAdmin } from "../../../../lib/admin-users.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../lib/rbac.mjs";

export async function GET(request: Request) {
  const { actor, response } = await requireApiActor(request, [
    PERMISSIONS.MANAGE_ALL_PRODUCTS,
    PERMISSIONS.MANAGE_OWN_PRODUCTS,
    PERMISSIONS.MANAGE_USERS_ROLES,
    PERMISSIONS.APPROVE_PRODUCTS,
  ]);
  if (response || !actor) return response;

  const sellers = await listSellersForAdmin(actor);
  return NextResponse.json({ sellers });
}
