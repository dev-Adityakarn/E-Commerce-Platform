import { NextResponse } from "next/server";
import {
  deleteAdminProduct,
  getAdminProductDetail,
  moderateProductStatus,
  updateAdminProduct,
} from "../../../../../lib/admin-products.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../../lib/rbac.mjs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { actor, response } = await requireApiActor(request, [
    PERMISSIONS.MANAGE_ALL_PRODUCTS,
    PERMISSIONS.MANAGE_OWN_PRODUCTS,
    PERMISSIONS.APPROVE_PRODUCTS,
  ]);
  if (response || !actor) return response;

  const { id } = await context.params;
  const product = await getAdminProductDetail(actor, id);
  if (!product) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }
  if ("forbidden" in product && product.forbidden) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  return NextResponse.json({ product });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { actor, response } = await requireApiActor(request, [
    PERMISSIONS.MANAGE_ALL_PRODUCTS,
    PERMISSIONS.MANAGE_OWN_PRODUCTS,
    PERMISSIONS.APPROVE_PRODUCTS,
  ]);
  if (response || !actor) return response;

  const { id } = await context.params;
  const body = await request.json();

  if (body?.moderateOnly) {
    const res = await moderateProductStatus(actor, id, {
      status: body.status,
      rejection_reason: body.rejection_reason,
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: res.error, missingFields: (res as { missingFields?: string[] }).missingFields || [] },
        { status: res.status },
      );
    }
    return NextResponse.json(res);
  }

  const res = await updateAdminProduct(actor, id, body);
  if (!res.ok) {
    return NextResponse.json(
      { error: res.error, missingFields: (res as { missingFields?: string[] }).missingFields || [] },
      { status: res.status },
    );
  }
  return NextResponse.json(res);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { actor, response } = await requireApiActor(
    request,
    PERMISSIONS.MANAGE_ALL_PRODUCTS,
  );
  if (response || !actor) return response;

  const { id } = await context.params;
  const res = await deleteAdminProduct(actor, id);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json(res);
}
