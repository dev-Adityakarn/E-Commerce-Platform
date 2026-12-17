import { NextResponse } from "next/server";
import { getSearchReports } from "../../../../../lib/admin-search.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../../lib/rbac.mjs";

export async function GET(request: Request) {
  const { actor, response } = await requireApiActor(request, [
    PERMISSIONS.MANAGE_SEARCH_SETTINGS,
  ]);
  if (response || !actor) return response;

  const { searchParams } = new URL(request.url);
  const days = Number(searchParams.get("days") || 7);
  const res = await getSearchReports(actor, days);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json(res);
}
