import { randomUUID } from "node:crypto";
import { pool } from "./db.mjs";
import { transaction } from "./checkout.mjs";
import { account } from "./work.mjs";
export class MarketError extends Error {}
const fail = (msg) => {
  throw new MarketError(msg);
};
function string(value, max, label, min = 1) {
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.trim().length > max
  )
    fail("Check " + label + ".");
  return value.trim();
}
function integer(value, min, max, label) {
  if (
    !/^\d+$/.test(String(value)) ||
    Number(value) < min ||
    Number(value) > max
  )
    fail("Check " + label + ".");
  return Number(value);
}
// Scope merchant sessions to the attached store and its actual business role.
const accountQuery = `SELECT a.id,a.role,a.seller_id,s.name store_name,s.kind store_kind
 FROM staff_account a LEFT JOIN seller s ON s.id=a.seller_id
 WHERE a.id=$1 AND a.enabled AND (a.role NOT IN ('seller','operator')
 OR (a.role='seller' AND s.kind='third_party') OR (a.role='operator' AND s.kind='first_party'))`;
async function actor(c, token, roles) {
  const {
    rows: [a],
  } = await c.query(accountQuery + " FOR SHARE OF a", [account(token)]);
  if (!a || !roles.includes(a.role))
    fail("Access unavailable for this account.");
  return a;
}
const audit = (c, a, id, action, details) =>
  c.query(
    "INSERT INTO market_audit(actor,subject,action,details) VALUES($1,$2,$3,$4)",
    [a.id, id, action, details],
  );
export async function fields(c, id) {
  return Object.keys((await latestTemplate(c, id)).schema).sort();
}
export async function category(token, name, parent, keys) {
  return transaction(async (c) => {
    const a = await actor(c, token, ["admin"]);
    const req = [
      ...new Set(
        keys
          .split(",")
          .map((k) => k.trim())
          .filter(Boolean),
      ),
    ];
    if (
      req.length > 12 ||
      req.some((k) => !/^\p{L}[\p{L}\p{N} -]{0,39}$/u.test(k))
    )
      fail("Use short, comma-separated attribute names.");
    if (
      parent &&
      !(await c.query("SELECT 1 FROM market_category WHERE id=$1", [parent]))
        .rowCount
    )
      fail("Unknown parent category.");
    const {
      rows: [r],
    } = await c.query(
      "INSERT INTO market_category(name,parent,required_keys) VALUES($1,$2,$3) RETURNING id",
      [string(name, 80, "category name", 2), parent || null, req],
    );
    await audit(c, a, r.id, "Category created", { required: req, parent });
    return r.id;
  });
}
export async function latestTemplate(c, id) {
  const {
    rows: [r],
  } = await c.query(
    "SELECT * FROM category_revision WHERE category_id=$1 ORDER BY version DESC LIMIT 1",
    [id],
  );
  if (!r) fail("Unknown category.");
  return r;
}
function normalizeAttrs(schema, attrs) {
  const result = {};
  for (const [key, rule] of Object.entries(schema)) {
    if (rule.type === "integer")
      result[key] = integer(attrs[key], 0, 10000000, key);
    else {
      result[key] = string(attrs[key], 120, key);
      if (rule.type === "choice" && !rule.choices.includes(result[key]))
        fail("Choose a permitted value for " + key + ".");
    }
  }
  if (Object.keys(attrs).some((k) => !Object.hasOwn(schema, k)))
    fail("Unexpected product attribute.");
  return result;
}
export async function sharedProduct(
  token,
  category,
  name,
  description,
  variant,
  attrs,
) {
  return transaction(async (c) => {
    const a = await actor(c, token, ["admin"]);
    await c.query("SELECT id FROM market_category WHERE id=$1 FOR SHARE", [
      category,
    ]);
    const revision = await latestTemplate(c, category);
    attrs = normalizeAttrs(revision.schema, attrs);
    const id = randomUUID(),
      variantId = randomUUID();
    await c.query("INSERT INTO product VALUES($1,$2,$3)", [
      id,
      string(name, 100, "product name", 2),
      string(description, 500, "description", 8),
    ]);
    await c.query(
      "INSERT INTO market_definition(product_id,category_id,attrs,version) VALUES($1,$2,$3,$4)",
      [id, category, attrs, revision.version],
    );
    await c.query("INSERT INTO variant VALUES($1,$2,$3)", [
      variantId,
      id,
      string(variant, 60, "variant name"),
    ]);
    await audit(c, a, id, "Shared product created", { variantId, attrs });
    return { id, variantId };
  });
}
async function verifyVariant(c, id) {
  const {
    rows: [d],
  } = await c.query(
    "SELECT d.*,r.schema FROM market_definition d JOIN category_revision r ON r.category_id=d.category_id AND r.version=d.version JOIN variant v ON v.product_id=d.product_id WHERE v.id=$1 AND NOT EXISTS(SELECT 1 FROM product_redirect WHERE source=d.product_id) FOR SHARE OF v,d",
    [id],
  );
  if (!d) fail("Choose a shared variant.");
  normalizeAttrs(d.schema, d.attrs);
}
function offerValues(x) {
  return {
    variant: string(x.variant, 80, "variant"),
    sku: string(x.sku, 64, "merchant SKU"),
    price: integer(x.price, 1, 10000000, "item price in paise"),
    units: integer(x.units, 0, 9999, "stock"),
  };
}
async function writeDraft(c, a, values, id, revision) {
  await c.query("SELECT pg_advisory_xact_lock_shared(708009)");
  const { variant, sku, price, units } = values;
  await verifyVariant(c, variant);
  if (
    (
      await c.query(
        "SELECT 1 FROM offer WHERE seller_id=$1 AND merchant_sku=$2",
        [a.seller_id, sku],
      )
    ).rowCount
  )
    fail("This SKU is already published.");
  let row;
  if (id) {
    ({
      rows: [row],
    } = await c.query(
      "UPDATE market_submission SET price=$4,units=$5,stage='Draft',revision=revision+1 WHERE id=$1 AND seller_id=$2 AND revision=$3 AND stage IN ('Draft','Returned') AND variant_id=$6 AND sku=$7 RETURNING id",
      [id, a.seller_id, revision, price, units, variant, sku],
    ));
    if (!row) fail("Draft changed or is unavailable.");
  } else {
    ({
      rows: [row],
    } = await c.query(
      "INSERT INTO market_submission(seller_id,variant_id,sku,price,units,stage) VALUES($1,$2,$3,$4,$5,'Draft') ON CONFLICT(seller_id,sku) DO NOTHING RETURNING id",
      [a.seller_id, variant, sku, price, units],
    ));
    if (!row) fail("This seller already has a draft for that SKU.");
  }
  await audit(c, a, row.id, "Draft saved", values);
  return row.id;
}
export async function saveOffer(token, x) {
  return transaction(async (c) =>
    writeDraft(
      c,
      await actor(c, token, ["seller", "operator"]),
      offerValues(x),
      x.id,
      x.revision,
    ),
  );
}
export async function importOffers(token, rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 100)
    fail("Supply 1–100 rows.");
  const results = [];
  for (const [index, row] of rows.entries()) {
    try {
      const status = await transaction(async (c) => {
        const a = await actor(c, token, ["seller", "operator"]);
        if (!row || typeof row !== "object") fail("Expected a row object.");
        const key = string(row.key, 80, "row key"),
          values = offerValues(row);
        await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
          a.seller_id + ":" + key,
        ]);
        const {
          rows: [prior],
        } = await c.query(
          "SELECT payload=$3::jsonb same FROM market_import WHERE seller_id=$1 AND row_key=$2",
          [a.seller_id, key, values],
        );
        if (prior) {
          if (!prior.same) fail("Row key already used for different data.");
          return "Already imported";
        }
        const id = await writeDraft(c, a, values);
        await c.query("INSERT INTO market_import VALUES($1,$2,$3,$4)", [
          a.seller_id,
          key,
          values,
          id,
        ]);
        return "Draft created";
      });
      results.push({ row: index + 1, status });
    } catch (e) {
      if (!(e instanceof MarketError)) throw e;
      results.push({ row: index + 1, status: e.message });
    }
  }
  return results;
}
export async function moderate(token, id, revision, action, reason = "") {
  return transaction(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock_shared(708009)");
    const submitting = action === "Submit";
    const a = await actor(
      c,
      token,
      submitting ? ["seller", "operator"] : ["moderator"],
    );
    const {
      rows: [d],
    } = await c.query(
      "SELECT * FROM market_submission WHERE id=$1 FOR UPDATE",
      [id],
    );
    if (
      !d ||
      (submitting && d.seller_id !== a.seller_id) ||
      Number(revision) !== d.revision
    )
      fail("Draft changed or is unavailable.");
    const target = {
      Submit: "Submitted",
      Return: "Returned",
      Approve: "Published",
    }[action];
    if (!target || d.stage !== (submitting ? "Draft" : "Submitted"))
      fail("Review the current draft state.");
    if (action === "Return") reason = string(reason, 280, "return reason");
    else await verifyVariant(c, d.variant_id);
    if (action === "Approve") {
      const offered = await c.query(
        "INSERT INTO offer VALUES($1,$2,$3,$4,'new',$5,0,2,4) ON CONFLICT(seller_id,merchant_sku) DO NOTHING",
        [d.id, d.variant_id, d.seller_id, d.sku, d.price],
      );
      if (!offered.rowCount) fail("This SKU is already published.");
      const stock = await c.query(
        "INSERT INTO stock SELECT $1,id,seller_id,$3 FROM warehouse WHERE seller_id=$2 ORDER BY id LIMIT 1",
        [d.id, d.seller_id, d.units],
      );
      if (!stock.rowCount) fail("Seller warehouse required.");
    }
    await c.query(
      "UPDATE market_submission SET stage=$2,reason=$3,revision=revision+1 WHERE id=$1",
      [id, target, action === "Return" ? reason : null],
    );
    await audit(c, a, id, target, {
      reason,
      revision: d.revision,
      price: d.price,
      units: d.units,
    });
    return target;
  });
}
export async function desk(token) {
  const {
    rows: [a],
  } = await pool.query(
    accountQuery + " AND a.role IN ('admin','seller','operator','moderator')",
    [account(token)],
  );
  if (!a) return null;
  const categories = (
    await pool.query("SELECT * FROM market_category ORDER BY name")
  ).rows;
  const variants = (
    await pool.query(
      "SELECT v.id,p.name,v.colour FROM variant v JOIN product p ON p.id=v.product_id JOIN market_definition d ON d.product_id=p.id WHERE NOT EXISTS(SELECT 1 FROM product_redirect WHERE source=p.id) ORDER BY p.name,v.colour",
    )
  ).rows;
  const drafts = (
    await pool.query(
      "SELECT d.*,p.name,v.colour,s.name seller FROM market_submission d JOIN seller s ON s.id=d.seller_id JOIN variant v ON v.id=d.variant_id JOIN product p ON p.id=v.product_id WHERE (d.seller_id=$1 OR ($2='moderator' AND d.stage<>'Draft')) ORDER BY p.name,d.sku",
      [a.seller_id, a.role],
    )
  ).rows;
  return { a, categories, variants, drafts };
}

// Offer terms are shared across warehouses; quantity belongs to one stock row.
const liveRows = `SELECT o.id,o.merchant_sku sku,o.price_paise price,p.name,v.colour,
 st.warehouse_id warehouse,st.quantity units,
 o.xmin::text||':'||st.xmin::text version
 FROM offer o JOIN variant v ON v.id=o.variant_id JOIN product p ON p.id=v.product_id
 JOIN stock st ON st.offer_id=o.id AND st.seller_id=o.seller_id
 WHERE o.seller_id=$1`;
export async function liveOffers(token, sku = "") {
  const {
    rows: [a],
  } = await pool.query(accountQuery, [account(token)]);
  if (!a || !["seller", "operator"].includes(a.role))
    fail("Store access required.");
  return (
    await pool.query(
      liveRows + " AND ($2='' OR o.merchant_sku=$2) ORDER BY p.name,v.colour,o.id,st.warehouse_id",
      [a.seller_id, sku],
    )
  ).rows;
}
export async function editLive(token, x) {
  return transaction(async (c) => {
    const a = await actor(c, token, ["seller", "operator"]);
    const values = {
      sku: string(x.sku, 64, "merchant SKU"),
      price: integer(x.price, 1, 10000000, "price"),
      units: integer(x.units, 0, 9999, "stock"),
    };
    const {
      rows: [before],
    } = await c.query(
      liveRows + " AND o.id=$2 AND st.warehouse_id=$3 FOR UPDATE OF o,st",
      [a.seller_id, x.id, x.warehouse],
    );
    if (!before) fail("Offer unavailable for this store.");
    if (before.version !== x.version)
      fail(
        "Offer or inventory changed. Review the current values before saving.",
      );
    if (
      (
        await c.query(
          "SELECT 1 FROM market_submission WHERE seller_id=$1 AND sku=$2 AND id::text<>$3",
          [a.seller_id, values.sku, x.id],
        )
      ).rowCount
    )
      fail("This store already uses that SKU.");
    try {
      await c.query(
        "UPDATE offer SET merchant_sku=$2,price_paise=$3 WHERE id=$1",
        [x.id, values.sku, values.price],
      );
      await c.query(
        "UPDATE stock SET quantity=$3 WHERE offer_id=$1 AND warehouse_id=$2",
        [x.id, x.warehouse, values.units],
      );
      await c.query(
        "UPDATE market_submission SET sku=$2,price=$3,units=$4,revision=revision+1 WHERE id::text=$1 AND stage='Published'",
        [x.id, values.sku, values.price, values.units],
      );
    } catch (e) {
      if (e.code === "23505") fail("This store already uses that SKU.");
      throw e;
    }
    await audit(c, a, x.id, "Published terms edited", {
      warehouse: x.warehouse,
      before: { sku: before.sku, price: before.price, units: before.units },
      after: values,
    });
  });
}

export async function evolveTemplate(
  token,
  id,
  version,
  key,
  type,
  options = "",
) {
  return transaction(async (c) => {
    const a = await actor(c, token, ["admin"]);
    key = string(key, 40, "attribute name");
    if (
      !/^\p{L}[\p{L}\p{M}\p{N} -]*$/u.test(key) ||
      ["constructor", "prototype", "__proto__"].includes(key)
    )
      fail("Invalid attribute name.");
    if (!["text", "integer", "choice"].includes(type))
      fail("Unsupported attribute type.");
    const rule = { type };
    if (type === "choice") {
      rule.choices = [
        ...new Set(options.split(",").map((s) => string(s, 80, "choice"))),
      ];
      if (rule.choices.length < 2 || rule.choices.length > 20)
        fail("Supply 2–20 choices.");
    }
    // Category creation and schema evolution must agree on inherited rules.
    await c.query("LOCK TABLE market_category IN SHARE ROW EXCLUSIVE MODE");
    const { rows: branch } = await c.query(
      `WITH RECURSIVE tree AS(SELECT id,parent FROM market_category WHERE id=$1 UNION ALL SELECT c.id,c.parent FROM market_category c JOIN tree ON tree.id=c.parent) SELECT c.* FROM market_category c JOIN tree USING(id) ORDER BY c.id FOR UPDATE OF c`,
      [id],
    );
    const root = branch.find((r) => r.id === id);
    if (!root) fail("Unknown category.");
    const prior = await latestTemplate(c, id);
    if (prior.version !== Number(version))
      fail("Template changed. Reload before saving.");
    if (
      root.parent &&
      Object.hasOwn((await latestTemplate(c, root.parent)).schema, key)
    )
      fail("Edit inherited fields in their owning category.");
    for (const node of branch) {
      const previous = await latestTemplate(c, node.id);
      if (
        node.id !== id &&
        !Object.hasOwn(prior.schema, key) &&
        Object.hasOwn(previous.schema, key)
      )
        fail("A descendant already defines this attribute.");
      const schema = { ...previous.schema, [key]: rule };
      await c.query("INSERT INTO category_revision VALUES($1,$2,$3)", [
        node.id,
        previous.version + 1,
        schema,
      ]);
      await audit(c, a, node.id, "Template revised", {
        version: previous.version + 1,
        key,
        rule,
      });
    }
  });
}
export async function correctProduct(token, id, previous, target, attrs) {
  return transaction(async (c) => {
    const a = await actor(c, token, ["moderator"]);
    const {
      rows: [d],
    } = await c.query(
      "SELECT d.* FROM market_definition d JOIN market_category c ON c.id=d.category_id WHERE d.product_id=$1 FOR UPDATE OF d FOR SHARE OF c",
      [id],
    );
    if (!d) fail("Unknown product.");
    const revision = await latestTemplate(c, d.category_id);
    if (
      d.version !== Number(previous) ||
      revision.version !== Number(target) ||
      d.version >= revision.version
    )
      fail("Template or product changed. Reload before reviewing.");
    const normalized = normalizeAttrs(revision.schema, attrs);
    await c.query(
      "UPDATE market_definition SET attrs=$2,version=$3 WHERE product_id=$1",
      [id, normalized, revision.version],
    );
    await audit(c, a, id, "Product template corrected", {
      previous: d.version,
      version: revision.version,
      before: d.attrs,
      after: normalized,
    });
  });
}
export async function templateDesk(token) {
  const {
    rows: [a],
  } = await pool.query(accountQuery, [account(token)]);
  if (!a || !["admin", "moderator"].includes(a.role)) return null;
  const { rows: categories } = await pool.query(
    "SELECT DISTINCT ON(c.name) c.id,c.name,r.version,r.schema FROM market_category c JOIN category_revision r ON r.category_id=c.id ORDER BY c.name,r.version DESC",
  );
  const { rows: pending } = await pool.query(
    `SELECT p.id,p.name,d.attrs,d.version,r.version target,r.schema FROM product p JOIN market_definition d ON d.product_id=p.id CROSS JOIN LATERAL(SELECT version,schema FROM category_revision WHERE category_id=d.category_id ORDER BY version DESC LIMIT 1) r WHERE d.version<r.version AND NOT EXISTS(SELECT 1 FROM product_redirect WHERE source=d.product_id) ORDER BY p.name`,
  );
  return { a, categories, pending };
}

export async function recordIdentity(token, id, maker, model, pack) {
  return transaction(async (c) => {
    const a = await actor(c, token, ["admin"]);
    const values = [
      id,
      string(maker, 100, "maker"),
      string(model, 120, "model"),
      integer(pack, 1, 9999, "pack units"),
    ];
    const inserted = await c.query(
      "INSERT INTO product_identity VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",
      values,
    );
    if (!inserted.rowCount)
      fail("This product already has a recorded identity.");
    await audit(c, a, id, "Product identity recorded", {
      maker: values[1],
      model: values[2],
      pack: values[3],
    });
  });
}
async function compatible(c, source, target) {
  if (source === target) fail("Choose two different products.");
  if (
    (
      await c.query(
        "SELECT 1 FROM product_redirect WHERE source IN ($1,$2) OR target=$1",
        [source, target],
      )
    ).rowCount
  )
    fail(
      "A redirect would form a chain or replace an existing canonical route.",
    );
  const {
    rows: [pair],
  } = await c.query(
    `SELECT a.category_id=b.category_id AND a.version=b.version AND a.attrs=b.attrs
 AND i.maker=j.maker AND i.model=j.model AND i.pack_units=j.pack_units AS same
 FROM market_definition a JOIN product_identity i ON i.product_id=a.product_id
 JOIN market_definition b ON b.product_id=$2 JOIN product_identity j ON j.product_id=b.product_id WHERE a.product_id=$1`,
    [source, target],
  );
  if (!pair?.same)
    fail("Category, attributes, maker, model and pack size must match.");
  const { rows } = await c.query(
    "SELECT id,product_id,colour,capacity_ml FROM variant WHERE product_id IN ($1,$2) ORDER BY colour,capacity_ml",
    [source, target],
  );
  const originals = rows.filter((v) => v.product_id === source),
    targets = rows.filter((v) => v.product_id === target);
  if (
    !originals.length ||
    originals.length !== targets.length ||
    originals.some((v, i) => v.colour !== targets[i].colour || v.capacity_ml !== targets[i].capacity_ml)
  )
    fail("Variant sets must match exactly.");
  return originals.map((v, i) => [v.id, targets[i].id]);
}
export async function proposeDuplicate(token, source, target, reason) {
  return transaction(async (c) => {
    const a = await actor(c, token, ["admin"]);
    reason = string(reason, 280, "review reason", 8);
    await compatible(c, source, target);
    const {
      rows: [r],
    } = await c.query(
      "INSERT INTO duplicate_review(source,target,reason,proposer) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id",
      [source, target, reason, a.id],
    );
    if (!r) fail("This product has a pending review.");
    await audit(c, a, source, "Duplicate proposed", { target, reason });
    return r.id;
  });
}
export async function decideDuplicate(token, id, approve) {
  return transaction(async (c) => {
    const a = await actor(c, token, ["moderator"]);
    const {
      rows: [r],
    } = await c.query("SELECT * FROM duplicate_review WHERE id=$1 FOR UPDATE", [
      id,
    ]);
    if (!r) fail("Review unavailable.");
    const state = approve ? "Approved" : "Declined";
    if (r.state === state) return;
    if (r.state !== "Pending") fail("Review already decided.");
    if (approve) {
      // Serialization covers canonical chains and concurrent seller draft/offer inserts.
      await c.query("SELECT pg_advisory_xact_lock(708009)");
      await c.query(
        "LOCK TABLE product_redirect,market_definition,variant,market_submission,offer IN SHARE ROW EXCLUSIVE MODE",
      );
      const mapping = await compatible(c, r.source, r.target);
      for (const [oldId, newId] of mapping) {
        await c.query("UPDATE offer SET variant_id=$2 WHERE variant_id=$1", [
          oldId,
          newId,
        ]);
        await c.query(
          "UPDATE market_submission SET variant_id=$2,revision=revision+1 WHERE variant_id=$1",
          [oldId, newId],
        );
      }
      await c.query("INSERT INTO product_redirect VALUES($1,$2,$3)", [
        r.source,
        r.target,
        id,
      ]);
      await audit(c, a, r.source, "Canonical route approved", {
        target: r.target,
        mapping,
      });
    }
    await c.query(
      "UPDATE duplicate_review SET reviewer=$2,state=$3 WHERE id=$1",
      [id, a.id, state],
    );
    await audit(c, a, r.source, "Duplicate " + state, { target: r.target });
  });
}
export async function duplicateDesk(token) {
  const {
    rows: [a],
  } = await pool.query(accountQuery, [account(token)]);
  if (!a || !["admin", "moderator"].includes(a.role)) return null;
  const { rows: products } = await pool.query(
    "SELECT p.id,p.name,i.maker,i.model,i.pack_units FROM product p JOIN market_definition d ON d.product_id=p.id LEFT JOIN product_identity i ON i.product_id=p.id WHERE NOT EXISTS(SELECT 1 FROM product_redirect WHERE source=p.id) ORDER BY p.name",
  );
  const { rows: reviews } = await pool.query(
    `SELECT r.*,p.name original,t.name canonical,i.maker,i.model,i.pack_units FROM duplicate_review r JOIN product p ON p.id=r.source JOIN product t ON t.id=r.target JOIN product_identity i ON i.product_id=r.source ORDER BY original`,
  );
  return { a, products, reviews };
}
