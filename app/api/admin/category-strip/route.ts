import { NextResponse } from "next/server";
import {
  createAdminStripItem,
  listAdminCategoryStrip,
  reorderAdminStripItems,
} from "../../../../lib/admin-home-merchandising.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../lib/rbac.mjs";

export async function GET(request: Request) {
  const { actor, response } = await requireApiActor(request, [PERMISSIONS.MANAGE_BANNERS_STRIP]);
  if (response || !actor) return response;
  const res = await listAdminCategoryStrip(actor);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json(res);
}

export async function POST(request: Request) {
  const { actor, response } = await requireApiActor(request, [PERMISSIONS.MANAGE_BANNERS_STRIP]);
  if (response || !actor) return response;
  const body = await request.json();
  const res = await createAdminStripItem(actor, body);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json(res, { status: 201 });
}

export async function PATCH(request: Request) {
  const { actor, response } = await requireApiActor(request, [PERMISSIONS.MANAGE_BANNERS_STRIP]);
  if (response || !actor) return response;
  const body = await request.json();
  const res = await reorderAdminStripItems(actor, body.orderedIds);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json(res);
}
