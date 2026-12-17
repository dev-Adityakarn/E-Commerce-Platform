import { NextResponse } from "next/server";
import {
  deleteHomeGroup,
  updateHomeGroup,
} from "../../../../../lib/admin-groups.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../../lib/rbac.mjs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { actor, response } = await requireApiActor(
    request,
    PERMISSIONS.MANAGE_HOME_GROUPS,
  );
  if (response || !actor) return response;

  const { id } = await context.params;
  const body = await request.json();
  const res = await updateHomeGroup(actor, id, body);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json(res);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { actor, response } = await requireApiActor(
    request,
    PERMISSIONS.MANAGE_HOME_GROUPS,
  );
  if (response || !actor) return response;

  const { id } = await context.params;
  const res = await deleteHomeGroup(actor, id);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json(res);
}
