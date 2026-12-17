import { cache } from "react";
import { accountCartOwner, getCurrentAccount } from "./auth.mjs";
import { pool } from "./db.mjs";
import { guestOwner } from "./session";
import {
  getImageBaseUrl,
  getSiteName,
  getSiteUrl,
  isIndexingEnabled,
  SITE_LOGO_PATH,
} from "./site-config.mjs";

export async function getCartCountForOwner(ownerHash) {
  if (!ownerHash) return 0;
  const {
    rows: [row],
  } = await pool.query(
    `SELECT COALESCE(SUM(l.units), 0)::int AS qty
     FROM basket b
     JOIN basket_line l ON l.basket_id = b.id
     WHERE b.owner_hash = $1 AND NOT b.closed`,
    [ownerHash],
  );
  return row?.qty || 0;
}

export const getViewerState = cache(async () => {
  const account = await getCurrentAccount();
  const cartOwnerHash = account
    ? accountCartOwner(account.id)
    : await guestOwner(false);
  const cartCount = await getCartCountForOwner(cartOwnerHash);

  let isAdminStaff = false;
  if (account) {
    const {
      rows: [r],
    } = await pool.query(
      "SELECT 1 FROM rbac_user_role WHERE account_id = $1 LIMIT 1",
      [account.id],
    );
    isAdminStaff = Boolean(r);
  }

  return {
    account: account
      ? {
          id: account.id,
          name: account.name,
          firstName: account.firstName || "",
          email: account.email,
          mobile: account.mobile,
          isAdminStaff,
        }
      : null,
    cartCount,
    siteName: getSiteName(),
    siteUrl: getSiteUrl(),
    logoPath: SITE_LOGO_PATH,
    imageBaseUrl: getImageBaseUrl(),
    indexingEnabled: isIndexingEnabled(),
  };
});

export async function getAccountOrders(accountId) {
  if (!accountId) return [];
  const { rows } = await pool.query(
    `SELECT
       p.id,
       p.placed_at,
       COALESCE(SUM(l.units * (l.price_paise + l.shipping_paise - l.unit_discount_paise)), 0)::int AS total_paise,
       COALESCE(SUM(l.units), 0)::int AS total_units,
       MIN(s.stage) AS stage,
       array_agg(DISTINCT l.title) AS item_titles
     FROM purchase p
     JOIN seller_order s ON s.purchase_id = p.id
     JOIN purchase_line l ON l.suborder_id = s.id
     WHERE p.account_id = $1
     GROUP BY p.id, p.placed_at
     ORDER BY p.placed_at DESC`,
    [accountId],
  );
  return rows;
}
