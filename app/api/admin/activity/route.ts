import { NextResponse } from "next/server";
import { listAdminActivity } from "../../../../lib/admin-users.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../lib/rbac.mjs";

export async function GET(request: Request) {
  const { response } = await requireApiActor(
    request,
    PERMISSIONS.VIEW_ACTIVITY_LOG,
  );
  if (response) return response;

  const { searchParams } = new URL(request.url);
  const data = await listAdminActivity({
    actorEmail: searchParams.get("actor") || "",
    action: searchParams.get("action") || "",
    entityType: searchParams.get("entityType") || "",
    dateFrom: searchParams.get("dateFrom") || "",
    dateTo: searchParams.get("dateTo") || "",
    page: Number(searchParams.get("page") || 1),
    pageSize: 30,
  });
  return NextResponse.json(data);
}
