import { NextResponse } from "next/server";
import { bulkPublishProducts } from "../../../../../lib/admin-products.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../../lib/rbac.mjs";

export async function POST(request: Request) {
  const { actor, response } = await requireApiActor(request, [
    PERMISSIONS.APPROVE_PRODUCTS,
  ]);
  if (response || !actor) return response;

  const body = await request.json();
  const res = await bulkPublishProducts(actor, body?.productIds || []);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json(res);
}
