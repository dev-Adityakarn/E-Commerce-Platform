import { NextResponse } from "next/server";
import { getCurrentAccount } from "./auth.mjs";
import { pool } from "./db.mjs";
import {
  ALL_PERMISSION_CODES,
  PERMISSION_LABELS,
  PERMISSIONS,
} from "./permissions.mjs";

export { ALL_PERMISSION_CODES, PERMISSION_LABELS, PERMISSIONS };

export function assertSameOrigin(request) {
  const method = request.method?.toUpperCase() || "GET";
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return null;
  }
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return null;
  try {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.host !== host) {
      return NextResponse.json(
        { error: "Cross-origin request blocked." },
        { status: 403 },
      );
    }
  } catch {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  return null;
}

export async function getActorContext() {
  const account = await getCurrentAccount();
  if (!account) return null;

  const { rows: roles } = await pool.query(
    `SELECT r.id, r.name, r.slug, r.permissions, r.is_system
     FROM rbac_user_role ur
     JOIN rbac_role r ON r.id = ur.role_id
     WHERE ur.account_id = $1
     ORDER BY r.is_system DESC, r.name ASC`,
    [account.id],
  );

  const permSet = new Set();
  for (const r of roles) {
    for (const p of r.permissions || []) {
      permSet.add(p);
    }
  }

  return {
    account,
    roles,
    permissions: permSet,
    has(perm) {
      return permSet.has(perm);
    },
    hasAny(perms) {
      return perms.some((p) => permSet.has(p));
    },
    isSuperAdmin: roles.some((r) => r.slug === "super-admin"),
    isStaff: permSet.size > 0,
  };
}

/**
 * @param {Request} request
 * @param {string | string[] | null} [requiredPermissions]
 */
export async function requireApiActor(request, requiredPermissions = null) {
  const originError = assertSameOrigin(request);
  if (originError) return { actor: null, response: originError };

  const actor = await getActorContext();
  if (!actor) {
    return {
      actor: null,
      response: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      ),
    };
  }

  if (!actor.isStaff) {
    return {
      actor: null,
      response: NextResponse.json({ error: "Forbidden." }, { status: 403 }),
    };
  }

  if (requiredPermissions) {
    const allowedList = Array.isArray(requiredPermissions)
      ? requiredPermissions
      : [requiredPermissions];
    if (!actor.hasAny(allowedList)) {
      return {
        actor: null,
        response: NextResponse.json(
          { error: "You do not have permission to perform this action." },
          { status: 403 },
        ),
      };
    }
  }

  return { actor, response: null };
}

export function isSellerComplianceComplete(seller) {
  if (!seller) return false;
  return Boolean(
    seller.business_name?.trim() &&
      seller.full_address?.trim() &&
      seller.customer_care_phone?.trim() &&
      seller.customer_care_email?.trim() &&
      (seller.gstin?.trim() || seller.msme_number?.trim()),
  );
}

export function getSellerComplianceMissingFields(seller) {
  const missing = [];
  if (!seller?.business_name?.trim()) missing.push("Seller business name");
  if (!seller?.full_address?.trim()) missing.push("Seller full address");
  if (!seller?.customer_care_phone?.trim()) missing.push("Seller customer care phone");
  if (!seller?.customer_care_email?.trim()) missing.push("Seller customer care email");
  if (!seller?.gstin?.trim() && !seller?.msme_number?.trim()) {
    missing.push("Seller GSTIN or MSME number");
  }
  return missing;
}

export async function ensureSellerProfileForAccount(client, accountId) {
  const {
    rows: [user],
  } = await client.query(
    "SELECT id, name, seller_id FROM user_account WHERE id = $1 FOR UPDATE",
    [accountId],
  );
  if (!user) throw new Error("Account not found");
  if (user.seller_id) {
    await client.query(
      "INSERT INTO warehouse (id, seller_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [`wh-${user.seller_id}`, user.seller_id],
    );
    return user.seller_id;
  }

  const sellerId = `usr-${accountId.slice(0, 8)}`;
  await client.query(
    `INSERT INTO seller (id, name, business_name, kind)
     VALUES ($1, $2, $2, 'third_party')
     ON CONFLICT (id) DO NOTHING`,
    [sellerId, user.name.slice(0, 80)],
  );
  await client.query(
    `INSERT INTO warehouse (id, seller_id)
     VALUES ($1, $2)
     ON CONFLICT (id) DO NOTHING`,
    [`wh-${sellerId}`, sellerId],
  );
  await client.query("UPDATE user_account SET seller_id = $2 WHERE id = $1", [
    accountId,
    sellerId,
  ]);
  return sellerId;
}

export async function logAdminActivity(
  client,
  actor,
  { action, entityType, entityId, oldValue = null, newValue = null },
) {
  await client.query(
    `INSERT INTO admin_activity_log (
       actor_id, actor_email, actor_name, action, entity_type, entity_id, old_value, new_value
     ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb)`,
    [
      actor.account.id,
      actor.account.email,
      actor.account.name,
      action,
      entityType,
      String(entityId),
      oldValue === null ? null : JSON.stringify(oldValue),
      newValue === null ? null : JSON.stringify(newValue),
    ],
  );
}
