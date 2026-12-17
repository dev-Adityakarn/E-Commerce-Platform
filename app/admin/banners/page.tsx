import { listAdminBanners } from "../../../lib/admin-home-merchandising.mjs";
import { getActorContext, PERMISSIONS } from "../../../lib/rbac.mjs";
import { ForbiddenCard } from "../components/forbidden-card";
import { BannersClient } from "./banners-client";

export const dynamic = "force-dynamic";

export default async function AdminBannersPage() {
  const actor = await getActorContext();
  if (!actor) return null;
  if (!actor.has(PERMISSIONS.MANAGE_BANNERS_STRIP)) {
    return <ForbiddenCard section="Banners" />;
  }

  const res = await listAdminBanners(actor);
  return (
    <BannersClient
      initialItems={(res.ok && res.items ? res.items : []) as never[]}
      initialWarnings={res.ok && res.warnings ? res.warnings : { tooMany: null }}
    />
  );
}
