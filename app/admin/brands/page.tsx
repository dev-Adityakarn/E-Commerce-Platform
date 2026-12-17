import { listBrands } from "../../../lib/admin-brands.mjs";
import { getActorContext, PERMISSIONS } from "../../../lib/rbac.mjs";
import { ForbiddenCard } from "../components/forbidden-card";
import { BrandsClient } from "./brands-client";

export const dynamic = "force-dynamic";

export default async function AdminBrandsPage() {
  const actor = await getActorContext();
  if (!actor) return null;
  if (!actor.has(PERMISSIONS.MANAGE_BRANDS)) {
    return <ForbiddenCard section="Brands" />;
  }

  const brands = await listBrands({});
  return <BrandsClient initialBrands={brands} />;
}
