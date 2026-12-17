import { NextResponse } from "next/server";
import {
  uploadBannerImage,
  uploadBrandLogoImage,
  uploadCategoryIconImage,
  uploadDescriptionImage,
  uploadProductDatasheetPdf,
  uploadProductImage,
} from "../../../../lib/media-storage.mjs";
import { PERMISSIONS, requireApiActor } from "../../../../lib/rbac.mjs";

export async function POST(request: Request) {
  const { actor, response } = await requireApiActor(request, [
    PERMISSIONS.MANAGE_CATEGORIES,
    PERMISSIONS.MANAGE_BRANDS,
    PERMISSIONS.MANAGE_BANNERS_STRIP,
    PERMISSIONS.MANAGE_ALL_PRODUCTS,
    PERMISSIONS.MANAGE_OWN_PRODUCTS,
  ]);
  if (response || !actor) return response;

  try {
    const formData = await request.formData();
    const kind = String(formData.get("kind") || "product");
    if (kind === "category" && !actor.has(PERMISSIONS.MANAGE_CATEGORIES)) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    if (kind === "brand" && !actor.has(PERMISSIONS.MANAGE_BRANDS)) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    if (kind === "banner" && !actor.has(PERMISSIONS.MANAGE_BANNERS_STRIP)) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
    }

    const arrayBuf = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    const productCode = String(formData.get("productCode") || "");
    const slug = String(formData.get("slug") || "");
    const index = Number(formData.get("index") || 1) || 1;

    if (kind === "category") {
      const result = await uploadCategoryIconImage(buffer);
      return NextResponse.json(result);
    }
    if (kind === "brand") {
      const result = await uploadBrandLogoImage(buffer);
      return NextResponse.json(result);
    }
    if (kind === "banner") {
      const rowType = String(formData.get("rowType") || "main");
      const variant = String(formData.get("variant") || "desktop");
      const result = await uploadBannerImage(buffer, { rowType, variant });
      return NextResponse.json(result);
    }
    if (kind === "description") {
      const result = await uploadDescriptionImage(buffer, { productCode, slug });
      return NextResponse.json(result);
    }
    if (kind === "datasheet") {
      const result = await uploadProductDatasheetPdf(buffer, {
        productCode,
        slug,
        originalName: file.name || "datasheet.pdf",
      });
      return NextResponse.json(result);
    }

    const result = await uploadProductImage(buffer, { productCode, slug, index });
    return NextResponse.json(result);
  } catch (err: unknown) {
    const e = err as { code?: string; status?: number; message?: string };
    if (e?.code === "R2_NOT_CONFIGURED") {
      return NextResponse.json({ error: e.message }, { status: 503 });
    }
    if (e?.status === 400) {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: e?.message || "Upload failed." },
      { status: 500 },
    );
  }
}
