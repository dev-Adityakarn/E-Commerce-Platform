import { NextResponse } from "next/server";
import { createBrand, listBrands } from "../../../../lib/admin-brands.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../lib/rbac.mjs";

export async function GET(request: Request) {
  const { actor, response } = await requireApiActor(request, [
    PERMISSIONS.MANAGE_BRANDS,
    PERMISSIONS.MANAGE_ALL_PRODUCTS,
    PERMISSIONS.MANAGE_OWN_PRODUCTS,
    PERMISSIONS.APPROVE_PRODUCTS,
  ]);
  if (response || !actor) return response;

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search") || "";
  const status = searchParams.get("status") || "";
  const approvedOnly = searchParams.get("approvedOnly") === "true";

  const brands = await listBrands({ search, status, approvedOnly });
  return NextResponse.json({ brands });
}

export async function POST(request: Request) {
  const { actor, response } = await requireApiActor(request, [
    PERMISSIONS.MANAGE_BRANDS,
    PERMISSIONS.MANAGE_ALL_PRODUCTS,
    PERMISSIONS.MANAGE_OWN_PRODUCTS,
  ]);
  if (response || !actor) return response;

  const body = await request.json();
  const res = await createBrand(actor, body);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json({ brand: res.brand }, { status: 201 });
}
