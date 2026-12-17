import { NextResponse } from "next/server";
import {
  createCategory,
  getCategoryTreeWithCounts,
  reorderCategories,
} from "../../../../lib/admin-categories.mjs";
import { listHomeGroups } from "../../../../lib/admin-groups.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../lib/rbac.mjs";

export async function GET(request: Request) {
  const { response } = await requireApiActor(request, [
    PERMISSIONS.MANAGE_CATEGORIES,
    PERMISSIONS.MANAGE_ALL_PRODUCTS,
    PERMISSIONS.MANAGE_OWN_PRODUCTS,
    PERMISSIONS.APPROVE_PRODUCTS,
  ]);
  if (response) return response;

  const [tree, groups] = await Promise.all([
    getCategoryTreeWithCounts(),
    listHomeGroups(),
  ]);
  return NextResponse.json({ ...tree, groups });
}

export async function POST(request: Request) {
  const { actor, response } = await requireApiActor(
    request,
    PERMISSIONS.MANAGE_CATEGORIES,
  );
  if (response || !actor) return response;

  const body = await request.json();
  const res = await createCategory(actor, body);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json(res, { status: 201 });
}

export async function PATCH(request: Request) {
  const { actor, response } = await requireApiActor(
    request,
    PERMISSIONS.MANAGE_CATEGORIES,
  );
  if (response || !actor) return response;

  const body = await request.json();
  const res = await reorderCategories(actor, body?.parentId || null, body?.orderedIds);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json(res);
}
