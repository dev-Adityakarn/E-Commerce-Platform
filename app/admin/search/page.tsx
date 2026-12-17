import { getSearchReports, getSearchSettings } from "../../../lib/admin-search.mjs";
import { getActorContext, PERMISSIONS } from "../../../lib/rbac.mjs";
import { ForbiddenCard } from "../components/forbidden-card";
import { SearchSettingsClient } from "./search-client";

export const dynamic = "force-dynamic";

export default async function AdminSearchPage() {
  const actor = await getActorContext();
  if (!actor) return null;
  if (!actor.has(PERMISSIONS.MANAGE_SEARCH_SETTINGS)) {
    return <ForbiddenCard section="Search Settings" />;
  }

  const [settings, reports7d] = await Promise.all([
    getSearchSettings(),
    getSearchReports(actor, 7),
  ]);

  return (
    <SearchSettingsClient
      initialSynonyms={settings.synonyms}
      initialCorrections={settings.corrections}
      initialReports={
        "days" in reports7d && reports7d.ok
          ? {
              days: reports7d.days ?? 7,
              topSearches: reports7d.topSearches ?? [],
              zeroResultSearches: reports7d.zeroResultSearches ?? [],
              zeroClickSearches: reports7d.zeroClickSearches ?? [],
            }
          : { days: 7, topSearches: [], zeroResultSearches: [], zeroClickSearches: [] }
      }
    />
  );
}
