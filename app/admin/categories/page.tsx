import { getCategoryTreeWithCounts } from "../../../lib/admin-categories.mjs";
import { listHomeGroups } from "../../../lib/admin-groups.mjs";
import { getActorContext, PERMISSIONS } from "../../../lib/rbac.mjs";
import { getImageBaseUrl } from "../../../lib/site-config.mjs";
import { ForbiddenCard } from "../components/forbidden-card";
import { CategoriesClient } from "./categories-client";

export const dynamic = "force-dynamic";

export default async function AdminCategoriesPage() {
  const actor = await getActorContext();
  if (!actor) return null;
  if (!actor.has(PERMISSIONS.MANAGE_CATEGORIES)) {
    return <ForbiddenCard section="Categories" />;
  }

  const [tree, groups] = await Promise.all([
    getCategoryTreeWithCounts(),
    listHomeGroups(),
  ]);

  return (
    <CategoriesClient
      initialRoots={tree.roots}
      initialFlat={tree.flat}
      initialGroups={groups}
      imageBaseUrl={getImageBaseUrl()}
    />
  );
}
