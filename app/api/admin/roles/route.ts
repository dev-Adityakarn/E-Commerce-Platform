import { NextResponse } from "next/server";
import {
  createCustomRole,
  deleteCustomRole,
  updateCustomRole,
} from "../../../../lib/admin-users.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../lib/rbac.mjs";

export async function POST(request: Request) {
  const { actor, response } = await requireApiActor(
    request,
    PERMISSIONS.MANAGE_USERS_ROLES,
  );
  if (response || !actor) return response;

  const body = await request.json();
  const res = await createCustomRole(actor, body);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json(res, { status: 201 });
}

export async function PATCH(request: Request) {
  const { actor, response } = await requireApiActor(
    request,
    PERMISSIONS.MANAGE_USERS_ROLES,
  );
  if (response || !actor) return response;

  const body = await request.json();
  const res = await updateCustomRole(actor, body?.id, body);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json(res);
}

export async function DELETE(request: Request) {
  const { actor, response } = await requireApiActor(
    request,
    PERMISSIONS.MANAGE_USERS_ROLES,
  );
  if (response || !actor) return response;

  const { searchParams } = new URL(request.url);
  const roleId = searchParams.get("id") || "";
  const res = await deleteCustomRole(actor, roleId);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json(res);
}
