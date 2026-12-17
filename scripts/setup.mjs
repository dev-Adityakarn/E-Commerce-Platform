import { readFile } from "node:fs/promises";
import { pool, requireDemo } from "../lib/db.mjs";
import { runSeed } from "./seed-categories.mjs";
requireDemo();
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(403921)");
  await client.query(
    "CREATE TABLE IF NOT EXISTS schema_history(version text PRIMARY KEY)",
  );
  for (const file of [
    "001_catalog.sql",
    "seed.sql",
    "002_checkout.sql",
    "003_fulfillment.sql",
    "004_fixture_ledger.sql",
    "005_purchase_finance.sql",
    "006_listings.sql",
    "007_market.sql",
    "008_catalog_versions.sql",
    "009_canonical.sql",
    "010_discovery.sql",
    "011_capacity.sql",
    "discovery_demo.sql",
    "012_offer_variant_index.sql",
    "013_search_vector.sql",
    "014_demo_attempt.sql",
    "015_quotations.sql",
    "016_invoice_document.sql",
    "017_quotation_discount.sql",
    "018_sample_documents.sql",
    "019_credit_documents.sql",
    "020_settlements.sql",
    "021_settlement_period.sql",
    "022_provider_simulator.sql",
    "023_parcel_tracking.sql",
    "024_returns.sql",
    "025_unit_remedies.sql",
    "026_operations.sql",
    "027_split_packages.sql",
    "028_replacement.sql",
    "029_cancellation.sql",
    "030_reverse_pickup.sql",
    "031_variant_exchange.sql",
    "032_support.sql",
    "033_storefront_admin.sql",
    "034_audit_detach.sql",
    "035_catalog_search_compliance.sql",
  ]) {
    const marker = await client.query(
      "INSERT INTO schema_history VALUES($1) ON CONFLICT DO NOTHING RETURNING version",
      [file],
    );
    if (marker.rowCount)
      await client.query(
        await readFile(new URL("../db/" + file, import.meta.url), "utf8"),
      );
  }
  await runSeed(client);
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
