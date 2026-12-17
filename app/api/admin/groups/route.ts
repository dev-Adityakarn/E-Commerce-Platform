import { NextResponse } from "next/server";
import {
  createHomeGroup,
  listHomeGroups,
  reorderHomeGroups,
} from "../../../../lib/admin-groups.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../lib/rbac.mjs";

export async function GET(request: Request) {
  const { response } = await requireApiActor(request, [
    PERMISSIONS.MANAGE_HOME_GROUPS,
    PERMISSIONS.MANAGE_CATEGORIES,
  ]);
  if (response) return response;
  const groups = await listHomeGroups();
  return NextResponse.json({ groups });
}

export async function POST(request: Request) {
  const { actor, response } = await requireApiActor(
    request,
    PERMISSIONS.MANAGE_HOME_GROUPS,
  );
  if (response || !actor) return response;

  const body = await request.json();
  const res = await createHomeGroup(actor, body);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json(res, { status: 201 });
}

export async function PATCH(request: Request) {
  const { actor, response } = await requireApiActor(
    request,
    PERMISSIONS.MANAGE_HOME_GROUPS,
  );
  if (response || !actor) return response;

  const body = await request.json();
  const res = await reorderHomeGroups(actor, body?.orderedIds);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json(res);
}
