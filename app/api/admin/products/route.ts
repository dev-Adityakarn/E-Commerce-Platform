import { NextResponse } from "next/server";
import {
  createAdminProduct,
  listAdminProducts,
} from "../../../../lib/admin-products.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../lib/rbac.mjs";

export async function GET(request: Request) {
  const { actor, response } = await requireApiActor(request, [
    PERMISSIONS.MANAGE_ALL_PRODUCTS,
    PERMISSIONS.MANAGE_OWN_PRODUCTS,
    PERMISSIONS.APPROVE_PRODUCTS,
  ]);
  if (response || !actor) return response;

  const { searchParams } = new URL(request.url);
  const data = await listAdminProducts(actor, {
    search: searchParams.get("search") || "",
    status: searchParams.get("status") || "",
    categoryId: searchParams.get("categoryId") || "",
    sellerId: searchParams.get("sellerId") || "",
    page: Number(searchParams.get("page") || 1),
    pageSize: Number(searchParams.get("pageSize") || 20),
  });
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const { actor, response } = await requireApiActor(request, [
    PERMISSIONS.MANAGE_ALL_PRODUCTS,
    PERMISSIONS.MANAGE_OWN_PRODUCTS,
  ]);
  if (response || !actor) return response;

  const body = await request.json();
  const res = await createAdminProduct(actor, body);
  if (!res.ok) {
    return NextResponse.json(
      { error: res.error, missingFields: (res as { missingFields?: string[] }).missingFields || [] },
      { status: res.status },
    );
  }
  return NextResponse.json(res, { status: 201 });
}
