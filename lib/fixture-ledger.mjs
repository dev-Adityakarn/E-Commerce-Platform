import { pool, requireDemo } from "./db.mjs";
async function atomic(fn) {
  requireDemo();
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const result = await fn(c);
    await c.query("COMMIT");
    return result;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
export async function fixtureSale() {
  return atomic(async (c) => {
    const {
      rows: [sale],
    } = await c.query("INSERT INTO fixture_sale DEFAULT VALUES RETURNING id");
    await c.query(
      "INSERT INTO fixture_item VALUES($1,'folio',1,100000,0),($1,'paper',2,50000,500),($1,'bind',1,200000,500)",
      [sale.id],
    );
    return sale.id;
  });
}
export async function postFixture(
  sale,
  key,
  version,
  seller = null,
  units = null,
) {
  return atomic(async (c) => {
    if (
      !(
        await c.query("SELECT id FROM fixture_sale WHERE id=$1 AND purchase_id IS NULL FOR UPDATE", [
          sale,
        ])
      ).rowCount
    )
      throw Error("Unknown fixture");
    const kind = seller === null ? "payment" : "refund";
    const {
      rows: [prior],
    } = await c.query(
      "SELECT * FROM fixture_event WHERE sale_id=$1 AND event_key=$2",
      [sale, key],
    );
    if (prior) {
      if (
        prior.kind !== kind ||
        prior.seller_id !== seller ||
        prior.units !== units ||
        prior.version !== version + 1
      )
        throw Error("Conflicting replay");
      return prior.version;
    }
    const {
      rows: [state],
    } = await c.query(
      "SELECT count(*)::integer AS version FROM fixture_event WHERE sale_id=$1",
      [sale],
    );
    if (state.version !== version) throw Error("Stale fixture version");
    if ((kind === "payment") !== (version === 0))
      throw Error("Invalid event order");
    const { rows: items } = await c.query(
      "SELECT * FROM fixture_item WHERE sale_id=$1 AND ($2::text IS NULL OR seller_id=$2)",
      [sale, seller],
    );
    if (!items.length) throw Error("Unknown seller");
    if (kind === "refund") {
      const {
        rows: [refund],
      } = await c.query(
        "SELECT coalesce(sum(units),0)::int AS refunded FROM fixture_event WHERE sale_id=$1 AND seller_id=$2 AND kind='refund'",
        [sale, seller],
      );
      if (
        !Number.isInteger(units) ||
        units <= 0 ||
        units + refund.refunded > items[0].units
      )
        throw Error("Refund exceeds available units");
    }
    await c.query("INSERT INTO fixture_event VALUES($1,$2,$3,$4,$5,$6)", [
      sale,
      key,
      version + 1,
      kind,
      seller,
      units,
    ]);
    for (const item of items) {
      const cash =
        (kind === "payment" ? item.units : -units) * item.price_paise;
      const commission =
        -Math.sign(cash) * Math.floor((Math.abs(cash) * item.rate_bp) / 10000);
      const own = item.rate_bp === 0 ? -cash : 0;
      await c.query(
        "INSERT INTO fixture_journal VALUES($1,$2,$3,$4,$5,$6,$7)",
        [
          sale,
          key,
          item.seller_id,
          cash,
          own,
          commission,
          -cash - own - commission,
        ],
      );
    }
    return version + 1;
  });
}
