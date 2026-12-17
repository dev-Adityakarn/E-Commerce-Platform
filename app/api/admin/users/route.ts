import { NextResponse } from "next/server";
import {
  listRoles,
  listUsersWithRoles,
  setUserRoles,
} from "../../../../lib/admin-users.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../lib/rbac.mjs";

export async function GET(request: Request) {
  const { response } = await requireApiActor(
    request,
    PERMISSIONS.MANAGE_USERS_ROLES,
  );
  if (response) return response;

  const { searchParams } = new URL(request.url);
  const [usersData, roles] = await Promise.all([
    listUsersWithRoles({
      search: searchParams.get("search") || "",
      page: Number(searchParams.get("page") || 1),
    }),
    listRoles(),
  ]);
  return NextResponse.json({ ...usersData, roles });
}

export async function PATCH(request: Request) {
  const { actor, response } = await requireApiActor(
    request,
    PERMISSIONS.MANAGE_USERS_ROLES,
  );
  if (response || !actor) return response;

  const body = await request.json();
  const res = await setUserRoles(actor, body?.accountId, body?.roleIds || []);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json(res);
}
