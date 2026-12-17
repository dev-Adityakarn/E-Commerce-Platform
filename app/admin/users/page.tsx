import { listRoles, listUsersWithRoles } from "../../../lib/admin-users.mjs";
import { getActorContext, PERMISSIONS } from "../../../lib/rbac.mjs";
import { ForbiddenCard } from "../components/forbidden-card";
import { UsersClient } from "./users-client";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const actor = await getActorContext();
  if (!actor) return null;
  if (!actor.has(PERMISSIONS.MANAGE_USERS_ROLES)) {
    return <ForbiddenCard section="Users & Roles" />;
  }

  const [usersData, roles] = await Promise.all([
    listUsersWithRoles({ page: 1, pageSize: 25 }),
    listRoles(),
  ]);

  return (
    <UsersClient
      currentUserId={actor.account.id}
      actorIsSuperAdmin={actor.isSuperAdmin}
      initialUsers={usersData.users}
      initialRoles={roles}
      initialTotal={usersData.total}
    />
  );
}
