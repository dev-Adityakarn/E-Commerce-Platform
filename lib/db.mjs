import { existsSync, readFileSync } from "node:fs";
import pg from "pg";
export const localUrl = "postgresql://folio@127.0.0.1:55432/folio_demo";
const connection = new URL(process.env.DATABASE_URL || localUrl);
if (
  !connection.password &&
  connection.hostname === "127.0.0.1" &&
  connection.port === (process.env.DEMO_PG_PORT || "55432") &&
  existsSync(".local/postgres-password")
) {
  connection.password = readFileSync(".local/postgres-password", "utf8");
}
export const pool = new pg.Pool({ connectionString: connection.href });
export function requireDemo() {
  const url = new URL(process.env.DATABASE_URL || localUrl);
  if (
    !["127.0.0.1", "localhost"].includes(url.hostname) ||
    url.pathname !== "/folio_demo"
  )
    throw Error("Development command requires loopback folio_demo");
}
