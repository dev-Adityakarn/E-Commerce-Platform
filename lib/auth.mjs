import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { pool, requireDemo } from "./db.mjs";
import { sendPasswordResetEmail } from "./mailer.mjs";
import { getSiteUrl, loadEnvLocal } from "./site-config.mjs";

export const AUTH_COOKIE_NAME = "folio_auth";
export const PASSWORD_MIN_LENGTH = 8;
export const GENERIC_LOGIN_ERROR = "Invalid email or password";
export const GENERIC_RESET_MESSAGE =
  "If an account exists for that email, we've sent a reset link";

const SESSION_MAX_AGE_SECONDS = 14 * 24 * 60 * 60;
const DUMMY_PASSWORD_HASH =
  "$2b$10$CwTycUXWue0Thq9StjUM0uJ8uY5P0gB5S2k0qG0E0uX/1e3Z1c6b2";

export function sha256Hex(value) {
  return createHash("sha256").update(value).digest("hex");
}

export function accountCartOwner(accountId) {
  return sha256Hex(`acct:${accountId}`);
}

export function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

export function extractFirstName(name) {
  const clean = String(name || "").trim();
  if (!clean) return "";
  return clean.split(/\s+/)[0] || "";
}

function shouldUseSecureCookies() {
  loadEnvLocal();
  if (process.env.COOKIE_HTTPS === "true") return true;
  try {
    return getSiteUrl().startsWith("https://") && process.env.COOKIE_HTTPS !== "false";
  } catch {
    return false;
  }
}

export async function setAuthCookie(rawToken) {
  const jar = await cookies();
  jar.set(AUTH_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(),
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearAuthCookie() {
  const jar = await cookies();
  jar.set(AUTH_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(),
    path: "/",
    maxAge: 0,
  });
}

export async function hashPassword(plain) {
  return bcrypt.hash(String(plain), 10);
}

export async function verifyPassword(plain, hash) {
  if (!hash) return false;
  return bcrypt.compare(String(plain), hash);
}

export async function checkRateLimit(
  client,
  bucketKey,
  maxAttempts = 10,
  windowSeconds = 900,
) {
  const res = await client.query(
    `INSERT INTO auth_rate_limit (bucket_key, attempts, window_started_at)
     VALUES ($1, 1, now())
     ON CONFLICT (bucket_key) DO UPDATE
     SET
       attempts = CASE
         WHEN auth_rate_limit.window_started_at < now() - ($2 || ' seconds')::interval THEN 1
         ELSE auth_rate_limit.attempts + 1
       END,
       window_started_at = CASE
         WHEN auth_rate_limit.window_started_at < now() - ($2 || ' seconds')::interval THEN now()
         ELSE auth_rate_limit.window_started_at
       END
     RETURNING attempts, EXTRACT(EPOCH FROM (window_started_at + ($2 || ' seconds')::interval - now()))::int AS retry_after`,
    [bucketKey, String(windowSeconds)],
  );
  const row = res.rows[0];
  return {
    allowed: row.attempts <= maxAttempts,
    retryAfterSeconds: Math.max(1, row.retry_after || windowSeconds),
  };
}

export async function createSessionRecord(client, accountId, sessionVersion) {
  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = sha256Hex(rawToken);
  await client.query(
    `INSERT INTO user_session (account_id, token_hash, session_version, expires_at)
     VALUES ($1, $2, $3, now() + ($4 || ' seconds')::interval)`,
    [accountId, tokenHash, sessionVersion, String(SESSION_MAX_AGE_SECONDS)],
  );
  return { rawToken, tokenHash };
}

export async function mergeGuestCartToAccount(guestOwnerHash, accountId, client) {
  if (!guestOwnerHash || !accountId) return;
  const targetOwner = accountCartOwner(accountId);
  if (guestOwnerHash === targetOwner) return;

  const guestRes = await client.query(
    "SELECT id FROM basket WHERE owner_hash = $1 AND NOT closed AND account_id IS NULL FOR UPDATE",
    [guestOwnerHash],
  );
  if (!guestRes.rowCount) return;
  const guestBasketId = guestRes.rows[0].id;

  let acctRes = await client.query(
    "SELECT id FROM basket WHERE account_id = $1 AND NOT closed FOR UPDATE",
    [accountId],
  );
  if (!acctRes.rowCount) {
    acctRes = await client.query(
      `INSERT INTO basket (owner_hash, account_id)
       VALUES ($1, $2)
       ON CONFLICT (owner_hash) WHERE NOT closed
       DO UPDATE SET account_id = EXCLUDED.account_id
       RETURNING id`,
      [targetOwner, accountId],
    );
  }
  const acctBasketId = acctRes.rows[0].id;
  if (acctBasketId === guestBasketId) return;

  await client.query(
    `INSERT INTO basket_line (basket_id, offer_id, units)
     SELECT $1, l.offer_id,
       GREATEST(1, LEAST(l.units, 99, COALESCE((SELECT sum(st.quantity)::int FROM stock st WHERE st.offer_id = l.offer_id), 99)))
     FROM basket_line l
     WHERE l.basket_id = $2
     ON CONFLICT (basket_id, offer_id) DO UPDATE
     SET units = LEAST(
       99,
       basket_line.units + EXCLUDED.units,
       GREATEST(1, COALESCE((SELECT sum(st.quantity)::int FROM stock st WHERE st.offer_id = EXCLUDED.offer_id), 99))
     )`,
    [acctBasketId, guestBasketId],
  );
  await client.query("DELETE FROM basket_line WHERE basket_id = $1", [guestBasketId]);
  await client.query("DELETE FROM basket WHERE id = $1", [guestBasketId]);
}

export async function getCurrentAccount() {
  try {
    const jar = await cookies();
    const rawToken = jar.get(AUTH_COOKIE_NAME)?.value || "";
    if (!/^[a-f0-9]{64}$/.test(rawToken)) return null;
    const tokenHash = sha256Hex(rawToken);
    const {
      rows: [row],
    } = await pool.query(
      `SELECT u.id, u.name, u.email, u.mobile, u.seller_id, u.session_version, u.created_at
       FROM user_session s
       JOIN user_account u ON u.id = s.account_id
       WHERE s.token_hash = $1
         AND s.expires_at > now()
         AND s.session_version = u.session_version`,
      [tokenHash],
    );
    if (!row) return null;
    return {
      ...row,
      firstName: extractFirstName(row.name),
    };
  } catch {
    return null;
  }
}

export async function ensureAccountBasket(accountId, client) {
  const ownerHash = accountCartOwner(accountId);
  await client.query(
    `INSERT INTO basket (owner_hash, account_id)
     VALUES ($1, $2)
     ON CONFLICT (owner_hash) WHERE NOT closed
     DO UPDATE SET account_id = EXCLUDED.account_id`,
    [ownerHash, accountId],
  );
  return ownerHash;
}

export async function registerAccount({
  name,
  email,
  mobile,
  password,
  guestOwnerHash,
  rateKey = "signup:global",
}) {
  requireDemo();
  const cleanName = String(name || "").trim();
  const cleanEmail = normalizeEmail(email);
  const cleanMobile = String(mobile || "").trim();
  const plainPassword = String(password || "");

  if (cleanName.length < 1 || cleanName.length > 120) {
    return { ok: false, status: 400, error: "Enter your full name." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, status: 400, error: "Enter a valid email address." };
  }
  const digits = cleanMobile.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) {
    return { ok: false, status: 400, error: "Enter a valid mobile number (10-15 digits)." };
  }
  if (plainPassword.length < PASSWORD_MIN_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
    };
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const rl = await checkRateLimit(client, `signup:${rateKey}`, 10, 900);
    if (!rl.allowed) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 429,
        error: "Too many sign-up attempts. Please try again in a few minutes.",
      };
    }

    const exists = await client.query(
      "SELECT 1 FROM user_account WHERE lower(email) = $1",
      [cleanEmail],
    );
    if (exists.rowCount > 0) {
      await client.query("COMMIT");
      return {
        ok: false,
        status: 409,
        error: "An account with that email already exists.",
      };
    }

    const passwordHash = await hashPassword(plainPassword);
    const {
      rows: [user],
    } = await client.query(
      `INSERT INTO user_account (name, email, mobile, password_hash)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, mobile, session_version`,
      [cleanName, cleanEmail, cleanMobile, passwordHash],
    );

    if (guestOwnerHash) {
      await mergeGuestCartToAccount(guestOwnerHash, user.id, client);
    }
    const { rawToken } = await createSessionRecord(
      client,
      user.id,
      user.session_version,
    );
    await client.query("COMMIT");
    await setAuthCookie(rawToken);
    return { ok: true, user: { ...user, firstName: extractFirstName(user.name) } };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function authenticateAccount({
  email,
  password,
  guestOwnerHash,
  rateKey = "login:global",
}) {
  requireDemo();
  const cleanEmail = normalizeEmail(email);
  const plainPassword = String(password || "");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const rl = await checkRateLimit(client, `login:${rateKey}:${cleanEmail || "blank"}`, 10, 900);
    if (!rl.allowed) {
      await client.query("COMMIT");
      return {
        ok: false,
        status: 429,
        error: "Too many login attempts. Please wait a few minutes and try again.",
      };
    }

    const {
      rows: [user],
    } = await client.query(
      `SELECT id, name, email, mobile, seller_id, password_hash, session_version
       FROM user_account
       WHERE lower(email) = $1`,
      [cleanEmail],
    );

    const passwordMatches = user
      ? await verifyPassword(plainPassword, user.password_hash)
      : await bcrypt.compare(plainPassword, DUMMY_PASSWORD_HASH);

    if (!user || !passwordMatches) {
      await client.query("COMMIT");
      return { ok: false, status: 401, error: GENERIC_LOGIN_ERROR };
    }

    if (guestOwnerHash) {
      await mergeGuestCartToAccount(guestOwnerHash, user.id, client);
    }
    const { rawToken } = await createSessionRecord(
      client,
      user.id,
      user.session_version,
    );
    await client.query("COMMIT");
    await setAuthCookie(rawToken);
    return {
      ok: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        mobile: user.mobile,
        seller_id: user.seller_id,
        firstName: extractFirstName(user.name),
      },
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function logoutCurrentSession() {
  try {
    const jar = await cookies();
    const rawToken = jar.get(AUTH_COOKIE_NAME)?.value || "";
    if (/^[a-f0-9]{64}$/.test(rawToken)) {
      await pool.query("DELETE FROM user_session WHERE token_hash = $1", [
        sha256Hex(rawToken),
      ]);
    }
  } finally {
    await clearAuthCookie();
  }
}

export async function requestPasswordReset({ email, rateKey = "forgot:global" }) {
  requireDemo();
  const cleanEmail = normalizeEmail(email);

  const client = await pool.connect();
  let emailJob = null;
  try {
    await client.query("BEGIN");
    const rl = await checkRateLimit(client, `forgot:${rateKey}:${cleanEmail || "blank"}`, 6, 900);
    if (!rl.allowed) {
      await client.query("COMMIT");
      return { ok: true, message: GENERIC_RESET_MESSAGE };
    }

    const {
      rows: [user],
    } = await client.query(
      "SELECT id, name, email FROM user_account WHERE lower(email) = $1",
      [cleanEmail],
    );

    if (user) {
      await client.query(
        "UPDATE password_reset_token SET used_at = now() WHERE account_id = $1 AND used_at IS NULL",
        [user.id],
      );
      const rawToken = randomBytes(32).toString("hex");
      const tokenHash = sha256Hex(rawToken);
      await client.query(
        `INSERT INTO password_reset_token (account_id, token_hash, expires_at)
         VALUES ($1, $2, now() + interval '30 minutes')`,
        [user.id, tokenHash],
      );
      emailJob = { to: user.email, name: user.name, token: rawToken };
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  if (emailJob) {
    await sendPasswordResetEmail(emailJob);
  }
  return { ok: true, message: GENERIC_RESET_MESSAGE };
}

export async function validateResetToken(rawToken) {
  const token = String(rawToken || "").trim();
  if (!/^[a-f0-9]{64}$/.test(token)) return false;
  const {
    rows: [row],
  } = await pool.query(
    `SELECT id
     FROM password_reset_token
     WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()`,
    [sha256Hex(token)],
  );
  return Boolean(row);
}

export async function consumePasswordResetToken({ rawToken, newPassword }) {
  requireDemo();
  const token = String(rawToken || "").trim();
  const plainPassword = String(newPassword || "");
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return { ok: false, status: 400, error: "This password reset link is invalid or has expired." };
  }
  if (plainPassword.length < PASSWORD_MIN_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
    };
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const {
      rows: [row],
    } = await client.query(
      `SELECT id, account_id
       FROM password_reset_token
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
       FOR UPDATE`,
      [sha256Hex(token)],
    );
    if (!row) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 400,
        error: "This password reset link is invalid or has expired.",
      };
    }

    const passwordHash = await hashPassword(plainPassword);
    await client.query(
      "UPDATE password_reset_token SET used_at = now() WHERE id = $1",
      [row.id],
    );
    await client.query(
      `UPDATE user_account
       SET password_hash = $2, session_version = session_version + 1, updated_at = now()
       WHERE id = $1`,
      [row.account_id, passwordHash],
    );
    await client.query("DELETE FROM user_session WHERE account_id = $1", [
      row.account_id,
    ]);
    await client.query("COMMIT");
    await clearAuthCookie();
    return { ok: true };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function updateAccountProfile(accountId, { name, email, mobile }) {
  requireDemo();
  const cleanName = String(name || "").trim();
  const cleanEmail = normalizeEmail(email);
  const cleanMobile = String(mobile || "").trim();
  if (cleanName.length < 1 || cleanName.length > 120) {
    return { ok: false, status: 400, error: "Enter a valid name." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, status: 400, error: "Enter a valid email address." };
  }
  const digits = cleanMobile.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) {
    return { ok: false, status: 400, error: "Enter a valid mobile number (10-15 digits)." };
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const dup = await client.query(
      "SELECT 1 FROM user_account WHERE lower(email) = $1 AND id <> $2",
      [cleanEmail, accountId],
    );
    if (dup.rowCount > 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 409, error: "That email address is already in use." };
    }
    const {
      rows: [updated],
    } = await client.query(
      `UPDATE user_account
       SET name = $2, email = $3, mobile = $4, updated_at = now()
       WHERE id = $1
       RETURNING id, name, email, mobile`,
      [accountId, cleanName, cleanEmail, cleanMobile],
    );
    await client.query("COMMIT");
    return { ok: true, user: { ...updated, firstName: extractFirstName(updated.name) } };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function changeAccountPassword(
  accountId,
  { currentPassword, newPassword },
) {
  requireDemo();
  const plainCurrent = String(currentPassword || "");
  const plainNext = String(newPassword || "");
  if (plainNext.length < PASSWORD_MIN_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `New password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
    };
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const {
      rows: [user],
    } = await client.query(
      "SELECT id, password_hash, session_version FROM user_account WHERE id = $1 FOR UPDATE",
      [accountId],
    );
    if (!user || !(await verifyPassword(plainCurrent, user.password_hash))) {
      await client.query("ROLLBACK");
      return { ok: false, status: 400, error: "Current password is incorrect." };
    }
    const nextHash = await hashPassword(plainNext);
    const nextVersion = user.session_version + 1;
    await client.query(
      `UPDATE user_account
       SET password_hash = $2, session_version = $3, updated_at = now()
       WHERE id = $1`,
      [accountId, nextHash, nextVersion],
    );
    await client.query("DELETE FROM user_session WHERE account_id = $1", [accountId]);
    const { rawToken } = await createSessionRecord(client, accountId, nextVersion);
    await client.query("COMMIT");
    await setAuthCookie(rawToken);
    return { ok: true };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
