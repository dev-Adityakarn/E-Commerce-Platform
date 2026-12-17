import { NextResponse } from "next/server";
import {
  deleteCategory,
  updateCategory,
} from "../../../../../lib/admin-categories.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../../lib/rbac.mjs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { actor, response } = await requireApiActor(
    request,
    PERMISSIONS.MANAGE_CATEGORIES,
  );
  if (response || !actor) return response;

  const { id } = await context.params;
  const body = await request.json();
  const res = await updateCategory(actor, id, body);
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
    PERMISSIONS.MANAGE_CATEGORIES,
  );
  if (response || !actor) return response;

  const { id } = await context.params;
  const res = await deleteCategory(actor, id);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json(res);
}
