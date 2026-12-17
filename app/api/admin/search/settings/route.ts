import { NextResponse } from "next/server";
import {
  deleteCorrection,
  deleteSynonymGroup,
  getSearchSettings,
  upsertCorrection,
  upsertSynonymGroup,
} from "../../../../../lib/admin-search.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../../lib/rbac.mjs";

export async function GET(request: Request) {
  const { actor, response } = await requireApiActor(request, [
    PERMISSIONS.MANAGE_SEARCH_SETTINGS,
  ]);
  if (response || !actor) return response;

  const data = await getSearchSettings();
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const { actor, response } = await requireApiActor(request, [
    PERMISSIONS.MANAGE_SEARCH_SETTINGS,
  ]);
  if (response || !actor) return response;

  const body = await request.json();
  if (body?.kind === "correction") {
    const res = await upsertCorrection(actor, body);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json(res, { status: body.id ? 200 : 201 });
  }

  const res = await upsertSynonymGroup(actor, body);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json(res, { status: body.id ? 200 : 201 });
}

export async function DELETE(request: Request) {
  const { actor, response } = await requireApiActor(request, [
    PERMISSIONS.MANAGE_SEARCH_SETTINGS,
  ]);
  if (response || !actor) return response;

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind") || "";
  const id = searchParams.get("id") || "";
  if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });

  const res =
    kind === "correction"
      ? await deleteCorrection(actor, id)
      : await deleteSynonymGroup(actor, id);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json(res);
}
