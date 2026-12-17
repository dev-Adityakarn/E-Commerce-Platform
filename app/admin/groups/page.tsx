import { listHomeGroups } from "../../../lib/admin-groups.mjs";
import { getActorContext, PERMISSIONS } from "../../../lib/rbac.mjs";
import { ForbiddenCard } from "../components/forbidden-card";
import { GroupsClient } from "./groups-client";

export const dynamic = "force-dynamic";

export default async function AdminGroupsPage() {
  const actor = await getActorContext();
  if (!actor) return null;
  if (!actor.has(PERMISSIONS.MANAGE_HOME_GROUPS)) {
    return <ForbiddenCard section="Home Page Groups" />;
  }
  const groups = await listHomeGroups();
  return <GroupsClient initialGroups={groups} />;
}
