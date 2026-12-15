import EmbeddedPostgres from "embedded-postgres";
import { randomBytes } from "node:crypto";
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
mkdirSync(".local", { recursive: true, mode: 0o700 });
const reportKey=".local/provider-simulator-key";
if (!existsSync(reportKey)) writeFileSync(reportKey,randomBytes(32),{mode:0o600,flag:"wx"});
const sessionKey = ".local/cart-session-key";
if (!existsSync(sessionKey))
  writeFileSync(sessionKey, randomBytes(32).toString("hex"), {
    mode: 0o600,
    flag: "wx",
  });
const key = ".local/postgres-password";
if (!existsSync(key))
  writeFileSync(key, randomBytes(32).toString("hex"), {
    mode: 0o600,
    flag: "wx",
  });
const db = new EmbeddedPostgres({
  user: "folio",
  password: readFileSync(key, "utf8"),
  port: Number(process.env.DEMO_PG_PORT || 55432),
  databaseDir: ".local/postgres",
  persistent: true,
  authMethod: "scram-sha-256",
  autoRehydrateSymlinks: true,
  postgresFlags: ["-h", "127.0.0.1", "-k", process.cwd() + "/.local"],
});
if (!existsSync(".local/postgres/PG_VERSION")) await db.initialise();
await db.start();
const client = db.getPgClient();
await client.connect();
if (
  !(await client.query("SELECT 1 FROM pg_database WHERE datname='folio_demo'"))
    .rowCount
)
  await db.createDatabase("folio_demo");
await client.end();
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, async () => {
    await db.stop();
    process.exit(0);
  });
