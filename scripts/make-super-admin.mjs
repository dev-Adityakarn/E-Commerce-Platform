import { pool, requireDemo } from "../lib/db.mjs";
import { loadEnvLocal } from "../lib/site-config.mjs";

loadEnvLocal();
requireDemo();

const email = (process.argv[2] || "").trim().toLowerCase();
if (!email || !email.includes("@")) {
  console.error("Usage: node scripts/make-super-admin.mjs <user-email>");
  process.exit(1);
}

const client = await pool.connect();
try {
  await client.query("BEGIN");
  const {
    rows: [user],
  } = await client.query(
    "SELECT id, name, email FROM user_account WHERE lower(email) = $1 FOR UPDATE",
    [email],
  );
  if (!user) {
    console.error(`No user account found with email: ${email}`);
    console.error("Sign up first at /sign-up, then re-run this command.");
    process.exitCode = 1;
    await client.query("ROLLBACK");
  } else {
    const {
      rows: [role],
    } = await client.query(
      "SELECT id FROM rbac_role WHERE slug = 'super-admin'",
    );
    if (!role) {
      throw Error("Super Admin role is missing; run npm run db:seed first.");
    }
    const inserted = await client.query(
      `INSERT INTO rbac_user_role (account_id, role_id)
       VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING account_id`,
      [user.id, role.id],
    );
    if (inserted.rowCount) {
      await client.query(
        `INSERT INTO admin_activity_log (actor_id, actor_email, actor_name, action, entity_type, entity_id, old_value, new_value)
         VALUES ($1, $2, $3, 'Role granted via CLI', 'user_role', $4, NULL, '{"role":"Super Admin"}'::jsonb)`,
        [user.id, user.email, user.name, String(user.id)],
      );
      console.log(`Granted Super Admin role to ${user.name} (${user.email}).`);
    } else {
      console.log(`${user.name} (${user.email}) already has Super Admin.`);
    }
    await client.query("COMMIT");
  }
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
