import { listBrands } from "../../../lib/admin-brands.mjs";
import { getCategoryTreeWithCounts } from "../../../lib/admin-categories.mjs";
import {
  listActiveSellers,
  listAdminProducts,
} from "../../../lib/admin-products.mjs";
import { listSellersForAdmin } from "../../../lib/admin-users.mjs";
import { getActorContext, PERMISSIONS } from "../../../lib/rbac.mjs";
import { getSiteName } from "../../../lib/site-config.mjs";
import { ForbiddenCard } from "../components/forbidden-card";
import { ProductsClient } from "./products-client";

export const dynamic = "force-dynamic";

export default async function AdminProductsPage() {
  const actor = await getActorContext();
  if (!actor) return null;

  const canManageAll = actor.has(PERMISSIONS.MANAGE_ALL_PRODUCTS);
  const canManageOwn = actor.has(PERMISSIONS.MANAGE_OWN_PRODUCTS);
  const canApprove = actor.has(PERMISSIONS.APPROVE_PRODUCTS);

  if (!canManageAll && !canManageOwn && !canApprove) {
    return <ForbiddenCard section="Products" />;
  }

  const [productsData, tree, sellers, mySellers, brands] = await Promise.all([
    listAdminProducts(actor, { page: 1, pageSize: 20 }),
    getCategoryTreeWithCounts(),
    canManageAll || canApprove ? listActiveSellers() : Promise.resolve([]),
    listSellersForAdmin(actor),
    listBrands({}),
  ]);

  return (
    <ProductsClient
      initialProducts={productsData.items}
      initialTotal={productsData.total}
      flatCategories={tree.flat}
      sellers={sellers.length ? sellers : mySellers}
      initialBrands={brands}
      siteName={getSiteName()}
      canManageAll={canManageAll}
      canManageOwn={canManageOwn}
      canApprove={canApprove}
      canManageBrands={actor.has(PERMISSIONS.MANAGE_BRANDS)}
      userSellerId={actor.account.seller_id || null}
    />
  );
}
