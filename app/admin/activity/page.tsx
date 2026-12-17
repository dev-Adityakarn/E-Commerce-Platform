import { listAdminActivity } from "../../../lib/admin-users.mjs";
import { getActorContext, PERMISSIONS } from "../../../lib/rbac.mjs";
import { ForbiddenCard } from "../components/forbidden-card";
import { ActivityClient } from "./activity-client";

export const dynamic = "force-dynamic";

export default async function AdminActivityPage() {
  const actor = await getActorContext();
  if (!actor) return null;
  if (!actor.has(PERMISSIONS.VIEW_ACTIVITY_LOG)) {
    return <ForbiddenCard section="Activity Log" />;
  }
  const data = await listAdminActivity({ page: 1, pageSize: 30 });
  return <ActivityClient initialEntries={data.entries} initialTotal={data.total} />;
}
