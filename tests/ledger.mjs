import assert from "node:assert/strict";
import { fixtureSale, postFixture } from "../lib/fixture-ledger.mjs";
import { pool } from "../lib/db.mjs";
try {
  const sale = await fixtureSale();
  const balances = async () =>
    (
      await pool.query(
        `SELECT sum(cash)::int AS cash,-sum(commission)::int AS commission,-sum(payable)::int AS payable,-sum(own_revenue)::int AS own,-sum(payable) FILTER(WHERE seller_id='paper')::int AS a,-sum(payable) FILTER(WHERE seller_id='bind')::int AS b,count(*)::int entries FROM fixture_journal WHERE sale_id=$1`,
        [sale],
      )
    ).rows[0];
  await postFixture(sale, "paid", 0);
  assert.deepEqual(await balances(), {
    cash: 400000,
    commission: 15000,
    payable: 285000,
    own: 100000,
    a: 95000,
    b: 190000,
    entries: 3,
  });
  await Promise.all([
    postFixture(sale, "refund-A", 1, "paper", 1),
    postFixture(sale, "refund-A", 1, "paper", 1),
  ]);
  const expected = {
    cash: 350000,
    commission: 12500,
    payable: 237500,
    own: 100000,
    a: 47500,
    b: 190000,
    entries: 4,
  };
  assert.deepEqual(await balances(), expected);
  await assert.rejects(
    postFixture(sale, "refund-A", 1, "paper", 2),
    /Conflicting/,
  );
  await assert.rejects(postFixture(sale, "late", 1, "bind", 1), /Stale/);
  await assert.rejects(postFixture(sale, "too-many", 2, "paper", 2), /exceeds/);
  await assert.rejects(
    pool.query("UPDATE fixture_journal SET cash=cash WHERE sale_id=$1", [sale]),
    /append-only/,
  );
  assert.deepEqual(await balances(), expected);
  console.log(
    "Payment, refund, concurrent replay, stale/conflicting events, over-refund and immutable balanced entries passed.",
  );
} finally {
  await pool.end();
}
