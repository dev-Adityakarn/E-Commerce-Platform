import { categoryCanonicalPath, productCanonicalPath } from "./category-slugs.mjs";
import { pool } from "./db.mjs";
import { mediaUrl, productMediaUrls } from "./media-storage.mjs";
import { SEARCH_RANKING_CONFIG, SEARCH_STOP_WORDS } from "./search-ranking-config.mjs";

const STUDIO_FALLBACK_COVER = {
  "tara-flask": { src: "/products/tara-flask.svg", alt: "Tara steel bottle" },
  "aangan-light": { src: "/products/aangan-light.svg", alt: "Aangan desk lamp" },
  "safar-pack": { src: "/products/safar-pack.svg", alt: "Safar daypack" },
  "field-notes": { src: "/products/field-notes.svg", alt: "Fieldwork Notebook" },
};

const CACHE_TTL_MS = 5000;
let metaCache = {
  expiresAt: 0,
  synonyms: [],
  corrections: new Map(),
  brands: [],
  categories: [],
};

const rateBuckets = new Map();

export function invalidateSearchCaches() {
  metaCache.expiresAt = 0;
}

export function checkSearchRateLimit(ip, maxPerMinute = 180) {
  const key = ip || "unknown";
  const now = Date.now();
  const windowMs = 60_000;
  let bucket = rateBuckets.get(key);
  if (!bucket || now - bucket.start > windowMs) {
    bucket = { start: now, count: 0 };
  }
  bucket.count += 1;
  rateBuckets.set(key, bucket);
  if (rateBuckets.size > 5000) {
    for (const [k, b] of rateBuckets) {
      if (now - b.start > windowMs) rateBuckets.delete(k);
    }
  }
  return bucket.count <= maxPerMinute;
}

export function normalizeText(str) {
  return String(str || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’"`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeHyphenSpace(str) {
  return normalizeText(str).replace(/[-_/]+/g, " ").replace(/\s+/g, " ").trim();
}

export function compactAlnum(str) {
  return normalizeText(str).replace(/[^a-z0-9]+/g, "");
}

export function extractUnitEquivalents(rawStr) {
  const text = normalizeText(rawStr);
  const forms = new Set();
  const entities = [];

  // Capacity mAh <-> Ah -> dotless canonical mAh token + exact mAh token
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(mah|ah)\b/g)) {
    const val = Number(m[1]);
    const unit = m[2];
    if (!Number.isFinite(val) || val <= 0) continue;
    const mah = unit === "mah" ? Math.round(val) : Math.round(val * 1000);
    forms.add(`${mah}mah`);
    forms.add(`cap${mah}mah`);
    if (mah % 1000 === 0) forms.add(`${mah / 1000}ah`);
    forms.add(`${String(+(mah / 1000).toFixed(3)).replace(".", "p")}ah`);
    entities.push({ kind: "capacity_mah", val: mah });
  }

  // Power kW <-> W -> canonical integer watts
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(kw|w)\b/g)) {
    const val = Number(m[1]);
    const unit = m[2];
    if (!Number.isFinite(val) || val <= 0) continue;
    const watts = unit === "kw" ? Math.round(val * 1000) : Math.round(val);
    forms.add(`${watts}w`);
    forms.add(`pwr${watts}w`);
    if (watts >= 1000 && watts % 1000 === 0) forms.add(`${watts / 1000}kw`);
  }

  // Voltage V -> canonical millivolts + integer volts
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(v|volt|volts)\b/g)) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > 0) {
      const mv = Math.round(val * 1000);
      forms.add(`${mv}mv`);
      if (Number.isInteger(val)) forms.add(`${val}v`);
      forms.add(`${String(val).replace(".", "p")}v`);
      entities.push({ kind: "voltage", val });
    }
  }

  // Current A -> canonical milliamps + integer amps
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(a|amp|amps)\b/g)) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > 0) {
      const ma = Math.round(val * 1000);
      forms.add(`${ma}ma`);
      if (Number.isInteger(val)) forms.add(`${val}a`);
      forms.add(`${String(val).replace(".", "p")}a`);
      entities.push({ kind: "current", val });
    }
  }

  // Energy kVA / Wh
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(kva|wh)\b/g)) {
    const val = Number(m[1]);
    if (!Number.isFinite(val) || val <= 0) continue;
    if (m[2] === "kva") forms.add(`${Math.round(val * 1000)}va`);
    else forms.add(`${Math.round(val * 1000)}mwh`);
    if (Number.isInteger(val)) forms.add(`${val}${m[2]}`);
  }

  // Series count S
  for (const m of text.matchAll(/\b(\d{1,2})\s*s\b/g)) {
    forms.add(`${m[1]}s`);
    entities.push({ kind: "series", val: `${m[1]}S` });
  }

  return { forms: Array.from(forms), entities };
}

function editDistanceLimited(a, b, maxDist) {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const n = a.length;
  const m = b.length;
  let prev = Array.from({ length: m + 1 }, (_, i) => i);
  for (let i = 1; i <= n; i++) {
    const cur = [i];
    let rowMin = cur[0];
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      cur.push(val);
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    prev = cur;
  }
  return prev[m];
}

async function getSearchMetadata(client = pool) {
  if (client === pool && metaCache.expiresAt > Date.now()) {
    return metaCache;
  }
  const [synRes, corrRes, brandRes, catRes] = await Promise.all([
    client.query("SELECT id, group_label, terms FROM search_synonym"),
    client.query("SELECT wrong_term, corrected_term FROM search_correction"),
    client.query(
      "SELECT id, name, slug, country FROM brand WHERE status = 'Approved' ORDER BY name ASC",
    ),
    client.query(
      `WITH RECURSIVE vis AS (
         SELECT id, name, slug, category_number, parent, level, filters
         FROM market_category
         WHERE parent IS NULL AND deleted_at IS NULL AND visible = true
         UNION ALL
         SELECT c.id, c.name, c.slug, c.category_number, c.parent, c.level, c.filters
         FROM market_category c
         JOIN vis v ON c.parent = v.id
         WHERE c.deleted_at IS NULL AND c.visible = true
       )
       SELECT * FROM vis`,
    ),
  ]);

  const corrections = new Map();
  for (const r of corrRes.rows) {
    corrections.set(normalizeText(r.wrong_term), normalizeText(r.corrected_term));
  }

  const next = {
    expiresAt: Date.now() + CACHE_TTL_MS,
    synonyms: synRes.rows.map((r) => ({
      id: r.id,
      label: r.group_label,
      terms: (r.terms || []).map((t) => normalizeText(t)).filter(Boolean),
    })),
    corrections,
    brands: brandRes.rows,
    categories: catRes.rows,
  };
  if (client === pool) metaCache = next;
  return next;
}

function escapeTsLexeme(tok) {
  return String(tok || "")
    .replace(/[^a-z0-9]+/gi, "")
    .trim();
}

export async function refreshProductSearchIndex(productId, client = pool) {
  const meta = await getSearchMetadata(client);
  const {
    rows: [p],
  } = await client.query(
    `SELECT p.id, p.name, p.code, p.slug, p.mpn, p.gtin, p.sku, p.brand, p.brand_id,
            p.generic_name, p.key_features, p.specs, p.description, p.description_html,
            p.primary_category_id, b.name AS brand_table_name,
            COALESCE(
              ARRAY(
                SELECT pac.category_id FROM product_additional_category pac WHERE pac.product_id = p.id
              ),
              '{}'
            ) AS additional_cat_ids
     FROM product p
     LEFT JOIN brand b ON b.id = p.brand_id
     WHERE p.id = $1`,
    [productId],
  );
  if (!p) return;

  const catById = new Map(meta.categories.map((c) => [c.id, c]));
  const catNames = [];
  const inheritedFilters = new Map();
  const seedCatIds = [p.primary_category_id, ...(p.additional_cat_ids || [])].filter(Boolean);
  for (const cid of seedCatIds) {
    let cur = catById.get(cid);
    const chain = [];
    while (cur) {
      chain.unshift(cur);
      catNames.push(cur.name);
      cur = cur.parent ? catById.get(cur.parent) : null;
    }
    for (const node of chain) {
      for (const f of Array.isArray(node.filters) ? node.filters : []) {
        inheritedFilters.set(f.name, f);
      }
    }
  }

  const brandName = p.brand_table_name || p.brand || "";
  const specsObj = p.specs && typeof p.specs === "object" ? p.specs : {};
  const specParts = [];
  for (const [k, v] of Object.entries(specsObj)) {
    if (v === null || v === undefined || v === "") continue;
    const fDef = inheritedFilters.get(k);
    const valStr = Array.isArray(v) ? v.join(" ") : String(v);
    specParts.push(`${k} ${valStr}`);
    if (fDef?.unit) {
      const joined = `${valStr}${fDef.unit}`;
      specParts.push(joined);
      for (const eq of extractUnitEquivalents(joined).forms) specParts.push(eq);
    }
  }

  const unitFormsFromTitle = extractUnitEquivalents(`${p.name} ${specParts.join(" ")}`).forms;
  const baseA = [
    p.mpn || "",
    p.sku || "",
    p.code || "",
    compactAlnum(p.mpn),
    compactAlnum(p.sku),
    p.name || "",
    normalizeHyphenSpace(p.name),
    compactAlnum(p.name),
  ]
    .filter(Boolean)
    .join(" ");

  const allCategoryText = catNames.map((n) => normalizeHyphenSpace(n)).join(" ");
  const synonymAdditions = [];
  const fullContext = normalizeHyphenSpace(
    [p.name, brandName, allCategoryText, ...(p.key_features || []), specParts.join(" ")].join(" "),
  );
  const compactContext = compactAlnum(fullContext);

  for (const group of meta.synonyms) {
    const matched = group.terms.some(
      (t) =>
        fullContext.includes(normalizeHyphenSpace(t)) ||
        compactContext.includes(compactAlnum(t)),
    );
    if (matched) {
      for (const t of group.terms) {
        synonymAdditions.push(normalizeHyphenSpace(t), compactAlnum(t));
      }
    }
  }
  // Light morphological bridges so "spot welder" matches "spot welding", etc.
  if (fullContext.includes("spot welding")) synonymAdditions.push("spot welder", "spot welders");
  if (fullContext.includes("spot welder")) synonymAdditions.push("spot welding");

  const baseB = [
    brandName,
    compactAlnum(brandName),
    catNames.join(" "),
    allCategoryText,
    synonymAdditions.join(" "),
  ]
    .filter(Boolean)
    .join(" ");

  const baseC = [
    ...(p.key_features || []),
    p.generic_name || "",
    specParts.join(" "),
    unitFormsFromTitle.join(" "),
  ]
    .filter(Boolean)
    .join(" ");

  const baseD = String(p.description || "");
  const fullNorm = normalizeHyphenSpace(`${baseA} ${baseB} ${baseC} ${baseD}`);
  const fullCompact = compactAlnum(`${p.mpn || ""} ${p.sku || ""} ${p.name || ""} ${brandName}`);

  await client.query(
    `UPDATE product
     SET search_norm = unaccent($2),
         search_compact = unaccent($3),
         search_text = (
           setweight(to_tsvector('simple', unaccent($4)), 'A') ||
           setweight(to_tsvector('simple', unaccent($5)), 'B') ||
           setweight(to_tsvector('simple', unaccent($6)), 'C') ||
           setweight(to_tsvector('simple', unaccent($7)), 'D')
         )
     WHERE id = $1`,
    [productId, fullNorm, fullCompact, baseA, baseB, baseC, baseD],
  );

  // Update alphabetic vocabulary tokens for typo tolerance (never fuzzy-match digits)
  const vocabWords = new Set(
    normalizeHyphenSpace(`${baseA} ${baseB} ${baseC}`)
      .split(/\s+/)
      .filter((w) => /^[a-z]{4,40}$/.test(w)),
  );
  if (vocabWords.size > 0) {
    const tokens = Array.from(vocabWords);
    await client.query(
      `INSERT INTO search_vocabulary_token (token, compact_token, doc_freq)
       SELECT t, t, 1 FROM unnest($1::text[]) AS t
       ON CONFLICT (token) DO UPDATE SET doc_freq = GREATEST(1, search_vocabulary_token.doc_freq)`,
      [tokens],
    );
  }
}

export async function refreshAllLiveSearchIndexes(client = pool) {
  invalidateSearchCaches();
  const { rows } = await client.query(
    "SELECT id FROM product WHERE status IN ('Live', 'Draft', 'Pending review')",
  );
  for (const r of rows) {
    await refreshProductSearchIndex(r.id, client);
  }
}

export async function parseSearchQuery(rawInput) {
  const meta = await getSearchMetadata();
  const trimmed = String(rawInput || "").trim().slice(0, SEARCH_RANKING_CONFIG.maxQueryLength);
  if (!trimmed) {
    return {
      raw: "",
      normalized: "",
      meaningfulTokens: [],
      expandedGroups: [],
      compactQuery: "",
      recognizedBrandIds: [],
      recognizedBrandNames: [],
      recognizedCategoryIds: [],
      matchedCategory: null,
      suggestedChips: [],
      unitEntities: [],
      correctionsApplied: [],
      didYouMean: null,
      tsQueryString: "",
      relaxedTsQueryString: "",
    };
  }

  const normSpace = normalizeHyphenSpace(trimmed);
  const compactQuery = compactAlnum(trimmed);
  const rawTokens = normSpace.split(/\s+/).filter(Boolean);

  // 1. Apply admin one-way corrections (especially numeric model corrections like 18560 -> 18650)
  const correctionsApplied = [];
  const correctedTokens = rawTokens.map((tok) => {
    const fix = meta.corrections.get(tok);
    if (fix && fix !== tok) {
      correctionsApplied.push({ from: tok, to: fix });
      return fix;
    }
    return tok;
  });
  const correctedNorm = correctedTokens.join(" ");

  // 2. Remove stop words while keeping meaningful constraints
  const filteredTokens = correctedTokens.filter((t) => !SEARCH_STOP_WORDS.has(t));
  const meaningfulTokens = filteredTokens.length > 0 ? filteredTokens : correctedTokens;
  const meaningfulNorm = meaningfulTokens.join(" ");
  const unitData = extractUnitEquivalents(meaningfulNorm);

  // 3. Recognize brands, categories, and specs in the query (without silently filtering)
  const recognizedBrands = [];
  for (const b of meta.brands) {
    const bn = normalizeHyphenSpace(b.name);
    const bc = compactAlnum(b.name);
    const firstWord = bn.split(" ")[0];
    if (
      meaningfulNorm.includes(bn) ||
      compactQuery.includes(bc) ||
      (firstWord.length >= 4 && meaningfulTokens.includes(firstWord))
    ) {
      recognizedBrands.push(b);
    }
  }

  // Match synonyms + categories
  const matchedSynonyms = [];
  for (const group of meta.synonyms) {
    const hit = group.terms.some(
      (t) =>
        meaningfulNorm.includes(normalizeHyphenSpace(t)) ||
        compactQuery.includes(compactAlnum(t)),
    );
    if (hit) matchedSynonyms.push(group);
  }

  let matchedCategory = null;
  const recognizedCategories = [];
  for (const c of meta.categories) {
    const cn = normalizeHyphenSpace(c.name);
    const cSlug = normalizeHyphenSpace(c.slug);
    const hitDirect =
      meaningfulNorm.includes(cn) ||
      meaningfulNorm.includes(cSlug) ||
      (cn.length >= 4 && meaningfulNorm.includes(cn.replace(/s$/, "")));
    const hitSyn = matchedSynonyms.some((g) =>
      g.terms.some((t) => cn.includes(normalizeHyphenSpace(t))),
    );
    if (hitDirect || hitSyn) {
      recognizedCategories.push(c);
      if (
        !matchedCategory ||
        c.level > matchedCategory.level ||
        (c.level === matchedCategory.level && cn.length > matchedCategory.name.length)
      ) {
        matchedCategory = c;
      }
    }
  }

  // Collect all descendant category IDs for recognized categories to compute entity bonus
  const recognizedCategoryIdSet = new Set();
  for (const rc of recognizedCategories) {
    recognizedCategoryIdSet.add(rc.id);
    const queue = [rc.id];
    while (queue.length) {
      const curId = queue.shift();
      for (const node of meta.categories) {
        if (node.parent === curId && !recognizedCategoryIdSet.has(node.id)) {
          recognizedCategoryIdSet.add(node.id);
          queue.push(node.id);
        }
      }
    }
  }

  // Build suggested 1-tap filter chips from recognized entities
  const suggestedChips = [];
  for (const b of recognizedBrands.slice(0, 2)) {
    suggestedChips.push({
      label: `Brand: ${b.name}`,
      key: "brand",
      value: b.slug,
    });
  }
  if (matchedCategory) {
    suggestedChips.push({
      label: `Category: ${matchedCategory.name}`,
      key: "category",
      value: String(matchedCategory.category_number),
    });
  }
  if (meaningfulNorm.includes("lifepo4") || meaningfulTokens.includes("lfp")) {
    suggestedChips.push({
      label: "Chemistry: LiFePO4",
      key: "f_chemistry",
      value: "LiFePO4",
    });
  } else if (meaningfulTokens.includes("nmc")) {
    suggestedChips.push({
      label: "Chemistry: NMC",
      key: "f_chemistry",
      value: "NMC",
    });
  }
  for (const ue of unitData.entities) {
    if (ue.kind === "series") {
      suggestedChips.push({
        label: `Series: ${ue.val}`,
        key: "f_series count",
        value: ue.val,
      });
    } else if (ue.kind === "capacity_mah" || ue.kind === "capacity_ah") {
      const mah = ue.kind === "capacity_mah" ? ue.val : ue.mah;
      if (mah >= 500 && mah <= 20000) {
        suggestedChips.push({
          label: `Capacity ~${mah} mAh`,
          key: "f_capacity",
          value: `${Math.max(100, Math.round(mah * 0.85))}-${Math.round(mah * 1.15)}`,
        });
      }
    }
  }

  // 4. Token-by-token expansion: synonyms, unit forms, numeric immunity, alpha typo matching
  const alphaCandidates = meaningfulTokens.filter((t) => /^[a-z]{4,40}$/.test(t));
  const fuzzyByToken = new Map();
  let bestDidYouMean = null;

  if (alphaCandidates.length > 0) {
    // Check trigram matches from search_vocabulary_token in one batch
    for (const word of alphaCandidates) {
      const maxEdits = word.length <= 7 ? 1 : 2;
      const { rows: trgmHits } = await pool.query(
        `SELECT token, doc_freq, similarity(token, $1) AS sim
         FROM search_vocabulary_token
         WHERE token % $1
         ORDER BY sim DESC, doc_freq DESC
         LIMIT 12`,
        [word],
      );
      const validFixes = [];
      for (const h of trgmHits) {
        if (h.token === word) {
          validFixes.unshift({ token: h.token, dist: 0, docFreq: h.doc_freq });
          continue;
        }
        const dist = editDistanceLimited(word, h.token, maxEdits);
        if (dist <= maxEdits) {
          validFixes.push({ token: h.token, dist, docFreq: h.doc_freq });
        }
      }
      fuzzyByToken.set(word, validFixes);
      const nonExact = validFixes.find((x) => x.dist > 0);
      const exactHit = validFixes.find((x) => x.dist === 0);
      if (nonExact && (!exactHit || nonExact.docFreq >= exactHit.docFreq * 2)) {
        bestDidYouMean = meaningfulTokens
          .map((t) => (t === word ? nonExact.token : t))
          .join(" ");
      }
    }
  }

  // Build AND-joined OR-groups for tsquery
  const groupExprs = [];
  const relaxedExprs = [];

  for (let i = 0; i < meaningfulTokens.length; i++) {
    const tok = meaningfulTokens[i];
    const nextTok = meaningfulTokens[i + 1];
    const pair = nextTok ? `${tok} ${nextTok}` : null;
    const forms = new Set([escapeTsLexeme(tok)]);

    // Hyphenless combined form for two adjacent alpha words ("e rickshaw" -> "erickshaw")
    if (pair && /^[a-z]+ [a-z]+$/.test(pair)) {
      forms.add(escapeTsLexeme(tok + nextTok));
    }

    // Synonym matches for tok or phrase
    for (const g of meta.synonyms) {
      const synNorms = g.terms.map((t) => normalizeHyphenSpace(t));
      const directHit =
        synNorms.includes(tok) || (pair && synNorms.includes(pair));
      if (directHit) {
        for (const t of g.terms) {
          const cleanWords = normalizeHyphenSpace(t)
            .split(/\s+/)
            .map(escapeTsLexeme)
            .filter(Boolean);
          if (cleanWords.length === 1) {
            forms.add(cleanWords[0]);
          } else if (cleanWords.length > 1) {
            // Also add compact phrase & key constituent terms
            forms.add(cleanWords.join(" & "));
            forms.add(escapeTsLexeme(cleanWords.join("")));
          }
        }
      }
    }

    // Light morphological stem bridge for welder/welding, cell/cells, battery/batteries
    if (tok === "welder" || tok === "welders") forms.add("welding");
    if (tok === "welding") forms.add("welder");
    if (tok === "cell") forms.add("cells");
    if (tok === "cells") forms.add("cell");
    if (tok === "battery") forms.add("batteries");
    if (tok === "batteries") forms.add("battery");

    // Unit conversion forms: replace decimal-stripped lexemes with canonical dotless unit tokens
    const pairUnit =
      pair && /^\d+(?:\.\d+)? (mah|ah|kw|w|v|volt|volts|a|amp|amps|kva|wh)$/.test(pair)
        ? extractUnitEquivalents(pair)
        : null;
    const singleUnit = /^\d+(?:\.\d+)?(mah|ah|kw|w|v|volt|volts|a|amp|amps|kva|wh|s)$/.test(tok)
      ? extractUnitEquivalents(tok)
      : null;
    if (pairUnit && pairUnit.forms.length) {
      forms.clear();
      for (const allUf of pairUnit.forms) {
        const uLex = escapeTsLexeme(allUf);
        if (uLex) forms.add(uLex);
      }
    } else if (singleUnit && singleUnit.forms.length) {
      forms.clear();
      for (const allUf of singleUnit.forms) {
        const uLex = escapeTsLexeme(allUf);
        if (uLex) forms.add(uLex);
      }
    }

    // Alpha typo fixes (numbers strictly excluded)
    if (fuzzyByToken.has(tok)) {
      for (const fx of fuzzyByToken.get(tok).slice(0, 4)) {
        const cleanFx = escapeTsLexeme(fx.token);
        if (cleanFx) forms.add(cleanFx);
      }
    }

    const cleanForms = Array.from(forms).filter(Boolean);
    if (cleanForms.length === 1) {
      const expr = cleanForms[0];
      groupExprs.push(expr);
      relaxedExprs.push(expr);
    } else if (cleanForms.length > 1) {
      const wrapped = `(${cleanForms.map((f) => (f.includes(" & ") ? `(${f})` : f)).join(" | ")})`;
      groupExprs.push(wrapped);
      relaxedExprs.push(wrapped);
    }

    // Consume second word if tok + nextTok was a numeric unit like "2600 mah"
    if (pair && /^\d+(?:\.\d+)? (mah|ah|kw|w|v|volt|volts|a|amp|amps|kva|wh)$/.test(pair)) {
      i += 1;
    }
  }

  // Also allow compact query match if user typed dashed model or fused phrase
  if (compactQuery.length >= 4 && !/^\d+$/.test(compactQuery) && groupExprs.length > 1) {
    // Kept in compact matching clause alongside tsquery
  }

  const tsQueryString = groupExprs.join(" & ");
  const relaxedTsQueryString = relaxedExprs.join(" | ");

  return {
    raw: trimmed,
    normalized: correctedNorm,
    meaningfulNorm,
    meaningfulTokens,
    compactQuery,
    recognizedBrandIds: recognizedBrands.map((b) => b.id),
    recognizedBrandNames: recognizedBrands.map((b) => b.name),
    recognizedCategoryIds: Array.from(recognizedCategoryIdSet),
    matchedCategory: matchedCategory
      ? {
          id: matchedCategory.id,
          name: matchedCategory.name,
          category_number: matchedCategory.category_number,
          href: categoryCanonicalPath(matchedCategory.slug, matchedCategory.category_number),
        }
      : null,
    suggestedChips: suggestedChips.slice(0, 4),
    unitEntities: unitData.entities,
    correctionsApplied,
    didYouMean: bestDidYouMean,
    tsQueryString,
    relaxedTsQueryString,
  };
}

function buildFilterFacetSummary(rows, activeFilters, filterDefs) {
  const {
    brands: selectedBrands,
    categoryNum: selectedCategoryNum,
    inStockOnly,
    origins: selectedOrigins,
    priceMin,
    priceMax,
    dynamicSpecs,
  } = activeFilters;

  function matchesRow(r, skipKey = null) {
    if (skipKey !== "category" && selectedCategoryNum) {
      if (!r._catNums.includes(selectedCategoryNum)) return false;
    }
    if (skipKey !== "brand" && selectedBrands.length > 0) {
      const bSlug = r._brandSlug;
      if (!bSlug || !selectedBrands.includes(bSlug)) return false;
    }
    if (skipKey !== "inStock" && inStockOnly) {
      if (!r.in_stock) return false;
    }
    if (skipKey !== "origin" && selectedOrigins.length > 0) {
      if (!r.country_of_origin || !selectedOrigins.includes(r.country_of_origin)) {
        return false;
      }
    }
    if (skipKey !== "price") {
      const pRupees = Math.round(r.price_paise / 100);
      if (priceMin !== null && pRupees < priceMin) return false;
      if (priceMax !== null && pRupees > priceMax) return false;
    }
    for (const [fName, fConstraint] of Object.entries(dynamicSpecs)) {
      if (skipKey === `spec:${fName}`) continue;
      const val = r.specs?.[fName];
      if (fConstraint.kind === "set") {
        if (val === undefined || val === null || val === "") return false;
        const valList = Array.isArray(val)
          ? val.map((x) => normalizeText(x))
          : [normalizeText(val)];
        const wanted = fConstraint.values.map((x) => normalizeText(x));
        if (!valList.some((x) => wanted.includes(x))) return false;
      } else if (fConstraint.kind === "range") {
        const num = Number(val);
        if (!Number.isFinite(num)) return false;
        if (fConstraint.min !== null && num < fConstraint.min) return false;
        if (fConstraint.max !== null && num > fConstraint.max) return false;
      } else if (fConstraint.kind === "bool") {
        if (!val || normalizeText(val) === "no" || normalizeText(val) === "false") {
          return false;
        }
      }
    }
    return true;
  }

  // Compute global price bounds over non-price-filtered rows
  const pricePool = rows.filter((r) => matchesRow(r, "price") && r.price_paise > 0);
  const priceBounds = pricePool.length
    ? {
        min: Math.floor(Math.min(...pricePool.map((r) => r.price_paise)) / 100),
        max: Math.ceil(Math.max(...pricePool.map((r) => r.price_paise)) / 100),
      }
    : { min: 0, max: 0 };

  // Brand facets
  const brandPool = rows.filter((r) => matchesRow(r, "brand"));
  const brandCounts = new Map();
  for (const r of brandPool) {
    if (!r._brandSlug || !r._brandLabel) continue;
    const prev = brandCounts.get(r._brandSlug) || {
      slug: r._brandSlug,
      name: r._brandLabel,
      count: 0,
    };
    prev.count += 1;
    brandCounts.set(r._brandSlug, prev);
  }
  const brandFacets = Array.from(brandCounts.values()).sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  );

  // Origin facets
  const originPool = rows.filter((r) => matchesRow(r, "origin"));
  const originCounts = new Map();
  for (const r of originPool) {
    const orig = (r.country_of_origin || "").trim();
    if (!orig) continue;
    originCounts.set(orig, (originCounts.get(orig) || 0) + 1);
  }
  const originFacets = Array.from(originCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  // In-stock count
  const inStockCount = rows.filter((r) => matchesRow(r, "inStock") && r.in_stock).length;

  // Dynamic category filter facets
  const specFacets = [];
  for (const f of filterDefs || []) {
    if (f.filterable === false) continue;
    if (normalizeText(f.name) === "brand") continue;
    const specPool = rows.filter((r) => matchesRow(r, `spec:${f.name}`));
    if (f.type === "dropdown" || f.type === "multi_select") {
      const counts = new Map();
      for (const r of specPool) {
        const val = r.specs?.[f.name];
        if (val === undefined || val === null || val === "") continue;
        const arr = Array.isArray(val) ? val : [val];
        for (const item of arr) {
          const clean = String(item).trim();
          if (!clean) continue;
          counts.set(clean, (counts.get(clean) || 0) + 1);
        }
      }
      const options = Array.from(counts.entries())
        .filter(([, cnt]) => cnt > 0)
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
      if (options.length > 0) {
        specFacets.push({
          name: f.name,
          type: "choice",
          unit: f.unit || null,
          options,
        });
      }
    } else if (f.type === "number") {
      const nums = specPool
        .map((r) => Number(r.specs?.[f.name]))
        .filter((n) => Number.isFinite(n));
      if (nums.length > 0) {
        const min = Math.min(...nums);
        const max = Math.max(...nums);
        if (min <= max) {
          specFacets.push({
            name: f.name,
            type: "range",
            unit: f.unit || null,
            min,
            max,
          });
        }
      }
    } else if (f.type === "boolean") {
      const yesCount = specPool.filter((r) => {
        const v = r.specs?.[f.name];
        return Boolean(v) && normalizeText(v) !== "no" && normalizeText(v) !== "false";
      }).length;
      if (yesCount > 0) {
        specFacets.push({
          name: f.name,
          type: "boolean",
          unit: null,
          count: yesCount,
        });
      }
    } else if (f.type === "text") {
      const counts = new Map();
      for (const r of specPool) {
        const val = r.specs?.[f.name];
        if (!val) continue;
        const clean = String(val).trim();
        if (clean) counts.set(clean, (counts.get(clean) || 0) + 1);
      }
      const options = Array.from(counts.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
      if (options.length > 0) {
        specFacets.push({
          name: f.name,
          type: "choice",
          unit: f.unit || null,
          options: options.slice(0, 15),
        });
      }
    }
  }

  const matchedRows = rows.filter((r) => matchesRow(r, null));

  return {
    matchedRows,
    facets: {
      priceBounds,
      inStockCount,
      brands: brandFacets,
      origins: originFacets,
      specs: specFacets,
    },
  };
}

function resolveCover(productRow, coverMedia) {
  if (coverMedia) {
    const resolved = productMediaUrls(coverMedia);
    return {
      src: resolved.url400 || resolved.url800,
      srcSet: resolved.srcSet,
      alt: resolved.alt_text || productRow.name,
      isPlaceholder: resolved.is_placeholder,
    };
  }
  const studio = STUDIO_FALLBACK_COVER[productRow.id];
  if (studio) return { src: studio.src, alt: studio.alt, isPlaceholder: false };
  return { src: "/placeholder-product.svg", alt: `${productRow.name} image coming soon`, isPlaceholder: true };
}

function extractKeySpecChips(specs, filterDefs) {
  if (!specs || typeof specs !== "object") return [];
  const keyDefs = (filterDefs || []).filter((f) => f.key_spec);
  const chips = [];
  for (const f of keyDefs.slice(0, 5)) {
    const val = specs[f.name];
    if (val === undefined || val === null || val === "") continue;
    const text = Array.isArray(val) ? val.join(", ") : String(val);
    chips.push({
      label: f.name,
      value: f.unit ? `${text} ${f.unit}` : text,
    });
  }
  return chips;
}

export async function searchProductsWithFacets(options = {}) {
  const {
    q = "",
    categoryId = null,
    categoryNumber = null,
    brands = [],
    priceMin = null,
    priceMax = null,
    inStockOnly = false,
    origins = [],
    dynamicSpecs = {},
    sort = "relevance",
    page = 1,
    pageSize = 24,
    logSearchEvent = false,
    filterDefsOverride = null,
  } = options;

  const parsed = q ? await parseSearchQuery(q) : null;
  const meta = await getSearchMetadata();
  const catById = new Map(meta.categories.map((c) => [c.id, c]));

  // Scope to category subtree if categoryId or categoryNumber was explicitly set on category page
  let scopedCategoryIds = null;
  const targetCatId =
    categoryId ||
    (categoryNumber
      ? meta.categories.find((c) => c.category_number === Number(categoryNumber))?.id
      : null);

  if (targetCatId) {
    scopedCategoryIds = [];
    const queue = [targetCatId];
    const seen = new Set();
    while (queue.length) {
      const cid = queue.shift();
      if (seen.has(cid)) continue;
      seen.add(cid);
      scopedCategoryIds.push(cid);
      for (const node of meta.categories) {
        if (node.parent === cid) queue.push(node.id);
      }
    }
  }

  const wCfg = SEARCH_RANKING_CONFIG.factors;
  const fw = wCfg[0].fieldWeights;
  const entityPts = wCfg[1].weightPoints;
  const stockPts = wCfg[2].weightPoints;
  const qualityPts = wCfg[3].weightPoints;
  const popPts = wCfg[4].weightPoints;

  async function runCandidateQuery(tsQueryStr) {
    const cleanQ = parsed?.meaningfulNorm || "";
    const compactQ = parsed?.compactQuery || "";
    const hasQuery = Boolean(parsed && parsed.raw);
    const brandIds = parsed?.recognizedBrandIds || [];
    const catIds = parsed?.recognizedCategoryIds || [];

    const { rows } = await pool.query(
      `SELECT
         p.id, p.name, p.brand, p.brand_id, b.name AS brand_name, b.slug AS brand_slug,
         p.slug, p.code, p.mpn, p.sku, p.description, p.specs, p.key_features,
         p.country_of_origin, p.specs_verified, p.mrp_paise, p.price_paise, p.stock_qty,
         p.updated_at, p.primary_category_id,
         c.name AS category_name, c.slug AS category_slug, c.category_number,
         ARRAY(
           SELECT pac.category_id FROM product_additional_category pac WHERE pac.product_id = p.id
         ) AS additional_cat_ids,
         (
           SELECT COALESCE(SUM(st.quantity), 0)::int
           FROM variant v JOIN purchasable_offer o ON o.variant_id = v.id JOIN stock st ON st.offer_id = o.id
           WHERE v.product_id = p.id
         ) AS offer_stock,
         COALESCE(
           (SELECT MIN(o.price_paise::bigint + o.shipping_paise) FROM variant v JOIN purchasable_offer o ON o.variant_id = v.id WHERE v.product_id = p.id AND EXISTS (SELECT 1 FROM stock st WHERE st.offer_id = o.id AND st.quantity > 0)),
           (SELECT MIN(o.price_paise::bigint + o.shipping_paise) FROM variant v JOIN purchasable_offer o ON o.variant_id = v.id WHERE v.product_id = p.id),
           p.price_paise::bigint
         ) AS effective_price,
         (
           SELECT MIN(h.price_paise)::int
           FROM product_price_history h
           WHERE h.product_id = p.id
             AND h.recorded_at >= now() - interval '30 days'
             AND h.price_paise > COALESCE(p.price_paise, 0)
         ) AS prior_30d_lowest_paise,
         (SELECT COUNT(*)::int FROM product_media pm WHERE pm.product_id = p.id AND NOT pm.is_placeholder) AS real_media_count,
         (
           SELECT row_to_json(m) FROM (
             SELECT id, key_400, key_800, key_1600, alt_text, is_placeholder
             FROM product_media pm WHERE pm.product_id = p.id ORDER BY pm.sort_order ASC LIMIT 1
           ) m
         ) AS cover_media,
         (
           SELECT COALESCE(SUM(sd.views + sd.add_to_cart * 3), 0)::int
           FROM product_stat_daily sd
           WHERE sd.product_id = p.id AND sd.stat_date >= CURRENT_DATE - 30
         ) AS pop_raw,
         CASE WHEN $1 = false THEN 0 ELSE (
           (CASE
             WHEN $2 <> '' AND (
               regexp_replace(lower(COALESCE(p.mpn,'')), '[^a-z0-9]+', '', 'g') = $2
               OR regexp_replace(lower(COALESCE(p.sku,'')), '[^a-z0-9]+', '', 'g') = $2
               OR lower(p.code) = $2
             ) THEN $6::float
             WHEN $2 <> '' AND p.search_compact LIKE '%' || $2 || '%' THEN ($6::float * 0.6)
             ELSE 0
           END)
           + (CASE WHEN $3 <> '' THEN ts_rank('{0.08, 0.18, 0.30, 0.45}', p.search_text, to_tsquery('simple', $3)) * $7::float ELSE 0 END)
           + (CASE WHEN $4 <> '' AND strpos(p.search_norm, $4) > 0 THEN 12 ELSE 0 END)
           + (CASE WHEN (cardinality($8::uuid[]) > 0 AND p.brand_id = ANY($8::uuid[]))
                     OR (cardinality($9::uuid[]) > 0 AND p.primary_category_id = ANY($9::uuid[])) THEN $10::float ELSE 0 END)
         ) END AS match_score
       FROM product p
       LEFT JOIN brand b ON b.id = p.brand_id
       LEFT JOIN market_category c ON c.id = p.primary_category_id
       WHERE p.status = 'Live'
         AND NOT EXISTS (SELECT 1 FROM product_redirect r WHERE r.source = p.id)
         AND ($5::uuid[] IS NULL OR p.primary_category_id = ANY($5::uuid[]) OR EXISTS (
           SELECT 1 FROM product_additional_category pac WHERE pac.product_id = p.id AND pac.category_id = ANY($5::uuid[])
         ))
         AND (
           $1 = false
           OR ($3 <> '' AND p.search_text @@ to_tsquery('simple', $3))
           OR ($2 <> '' AND p.search_compact LIKE '%' || $2 || '%')
           OR ($4 <> '' AND strpos(p.search_norm, $4) > 0)
         )`,
      [
        hasQuery,
        compactQ,
        tsQueryStr || "",
        cleanQ,
        scopedCategoryIds,
        fw.exactModel,
        fw.title,
        brandIds,
        catIds,
        entityPts,
      ],
    );

    return rows.map((r) => {
      const avail = Math.max(Number(r.offer_stock ?? 0), Number(r.stock_qty ?? 0));
      const inStock = avail > 0;
      const pricePaise = Number(r.effective_price ?? r.price_paise ?? 0);
      const catNums = [];
      const allCats = [r.primary_category_id, ...(r.additional_cat_ids || [])].filter(Boolean);
      for (const cid of allCats) {
        let cur = catById.get(cid);
        while (cur) {
          catNums.push(cur.category_number);
          cur = cur.parent ? catById.get(cur.parent) : null;
        }
      }

      const specCount = r.specs && typeof r.specs === "object" ? Object.keys(r.specs).length : 0;
      const qualityScore = Math.min(
        qualityPts,
        (r.specs_verified ? 5 : 0) + Math.min(3, r.real_media_count || 0) + Math.min(2, specCount / 3),
      );
      const popScore = Math.min(popPts, Math.log10(1 + (r.pop_raw || 0)) * 2);
      const totalScore =
        Number(r.match_score || 0) + (inStock ? stockPts : 0) + qualityScore + popScore;

      // Prior 30-day lowest price discount rule (Change 5)
      const priorLow = r.prior_30d_lowest_paise ? Number(r.prior_30d_lowest_paise) : null;
      const discountPercent =
        priorLow && pricePaise > 0 && pricePaise < priorLow
          ? Math.round(((priorLow - pricePaise) / priorLow) * 100)
          : 0;

      const bLabel = r.brand_name || r.brand || "";
      const bSlug = r.brand_slug || (bLabel ? compactAlnum(bLabel) : "");

      return {
        ...r,
        price_paise: pricePaise,
        in_stock: inStock,
        available_qty: avail,
        prior_price_paise: discountPercent > 0 ? priorLow : null,
        discount_percent: discountPercent,
        _brandLabel: bLabel,
        _brandSlug: bSlug,
        _catNums: [...new Set(catNums)],
        _rankScore: totalScore,
      };
    });
  }

  let baseCandidates = await runCandidateQuery(parsed?.tsQueryString || "");

  // Fallback relaxed results if strict query matched 0 products
  let relaxedFallback = null;
  if (parsed && parsed.raw && baseCandidates.length === 0 && parsed.relaxedTsQueryString) {
    const relaxedRows = await runCandidateQuery(parsed.relaxedTsQueryString);
    if (relaxedRows.length > 0) {
      relaxedRows.sort((a, b) => b._rankScore - a._rankScore);
      relaxedFallback = relaxedRows.slice(0, 12);
    }
  }

  // Category breakdown from baseCandidates (for Search Page Category facet counts)
  const catFacetCounts = new Map();
  for (const r of baseCandidates) {
    const cid = r.primary_category_id;
    const node = catById.get(cid);
    if (!node) continue;
    const prev = catFacetCounts.get(node.category_number) || {
      category_number: node.category_number,
      name: node.name,
      slug: node.slug,
      count: 0,
    };
    prev.count += 1;
    catFacetCounts.set(node.category_number, prev);
  }
  const categoryFacets = Array.from(catFacetCounts.values()).sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  );

  // Determine dynamic filter defs: explicit category override OR selected category OR single uniform result category
  let effectiveFilterDefs = filterDefsOverride;
  if (!effectiveFilterDefs) {
    let singleCatId = targetCatId;
    if (!singleCatId && categoryFacets.length === 1) {
      singleCatId = catById.get(
        meta.categories.find((c) => c.category_number === categoryFacets[0].category_number)?.id,
      )?.id;
    }
    if (singleCatId) {
      const merged = new Map();
      const chain = [];
      let cur = catById.get(singleCatId);
      while (cur) {
        chain.unshift(cur);
        cur = cur.parent ? catById.get(cur.parent) : null;
      }
      for (const node of chain) {
        for (const f of Array.isArray(node.filters) ? node.filters : []) {
          merged.set(f.name, f);
        }
      }
      effectiveFilterDefs = Array.from(merged.values());
    } else {
      effectiveFilterDefs = [];
    }
  }

  const { matchedRows, facets } = buildFilterFacetSummary(
    baseCandidates,
    {
      brands,
      categoryNum: categoryNumber ? Number(categoryNumber) : null,
      inStockOnly,
      origins,
      priceMin,
      priceMax,
      dynamicSpecs,
    },
    effectiveFilterDefs,
  );

  // Sort matched rows
  matchedRows.sort((a, b) => {
    if (sort === "price-asc" || sort === "price_asc") {
      return a.price_paise - b.price_paise || a.name.localeCompare(b.name);
    }
    if (sort === "price-desc" || sort === "price_desc") {
      return b.price_paise - a.price_paise || a.name.localeCompare(b.name);
    }
    if (sort === "newest") {
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    }
    return b._rankScore - a._rankScore || a.name.localeCompare(b.name);
  });

  // Format paginated rows
  const totalCount = matchedRows.length;
  const offset = (Math.max(1, page) - 1) * pageSize;
  const paged = matchedRows.slice(offset, offset + pageSize).map((r) => ({
    id: r.id,
    name: r.name,
    brand: r._brandLabel,
    slug: r.slug,
    code: r.code,
    href: productCanonicalPath(r.slug, r.code),
    description: r.description,
    price_paise: r.price_paise,
    mrp_paise: r.mrp_paise ? Number(r.mrp_paise) : null,
    prior_price_paise: r.prior_price_paise,
    discount_percent: r.discount_percent,
    in_stock: r.in_stock,
    country_of_origin: r.country_of_origin || null,
    category_name: r.category_name,
    cover: resolveCover(r, r.cover_media),
    key_specs: extractKeySpecChips(r.specs, effectiveFilterDefs),
  }));

  const formattedRelaxed = relaxedFallback
    ? relaxedFallback.map((r) => ({
        id: r.id,
        name: r.name,
        brand: r._brandLabel,
        slug: r.slug,
        code: r.code,
        href: productCanonicalPath(r.slug, r.code),
        description: r.description,
        price_paise: r.price_paise,
        mrp_paise: r.mrp_paise ? Number(r.mrp_paise) : null,
        prior_price_paise: r.prior_price_paise,
        discount_percent: r.discount_percent,
        in_stock: r.in_stock,
        cover: resolveCover(r, r.cover_media),
        key_specs: extractKeySpecChips(r.specs, effectiveFilterDefs),
      }))
    : [];

  // Record anonymized search event when full query matches /search page
  let searchEventId = null;
  if (logSearchEvent && parsed?.raw) {
    try {
      const ev = await pool.query(
        `INSERT INTO search_query_log (raw_query, normalized_query, result_count)
         VALUES ($1, $2, $3) RETURNING id`,
        [parsed.raw, parsed.normalized, totalCount],
      );
      searchEventId = ev.rows[0]?.id || null;
    } catch {
      // Never block search response on log insert
    }
  }

  // Popular categories helper for empty results
  const popularCategories = meta.categories
    .filter((c) => c.show_on_home || c.level === 1)
    .slice(0, 6)
    .map((c) => ({
      name: c.name,
      href: categoryCanonicalPath(c.slug, c.category_number),
    }));

  // Evaluate Did You Mean threshold when current results < 3
  let didYouMean = null;
  if (parsed?.didYouMean && baseCandidates.length < 3) {
    didYouMean = parsed.didYouMean;
  }

  return {
    products: paged,
    totalCount,
    page,
    pageSize,
    facets: {
      ...facets,
      categories: categoryFacets,
    },
    parsedQuery: parsed,
    didYouMean,
    relaxedProducts: formattedRelaxed,
    popularCategories,
    searchEventId,
  };
}

export async function getAutocompleteSuggestions(rawInput) {
  const q = String(rawInput || "").trim().slice(0, SEARCH_RANKING_CONFIG.maxQueryLength);
  if (q.length < SEARCH_RANKING_CONFIG.autocompleteMinChars) {
    // Return top recent/popular searches for empty state
    const { rows: popRows } = await pool.query(
      `SELECT normalized_query AS query, COUNT(*)::int AS hits
       FROM search_query_log
       WHERE created_at >= now() - interval '30 days' AND result_count > 0
       GROUP BY normalized_query
       ORDER BY hits DESC
       LIMIT 5`,
    );
    return {
      queries: [],
      categories: [],
      brands: [],
      products: [],
      popularSearches: popRows.map((r) => r.query),
    };
  }

  const parsed = await parseSearchQuery(q);
  const like = `%${normalizeHyphenSpace(parsed.normalized || q)}%`;
  const compactLike = `%${parsed.compactQuery || compactAlnum(q)}%`;
  const meta = await getSearchMetadata();

  const catMatches = meta.categories
    .filter((c) => normalizeHyphenSpace(c.name).includes(normalizeHyphenSpace(parsed.normalized || q)))
    .slice(0, 3)
    .map((c) => ({
      id: c.id,
      name: c.name,
      href: categoryCanonicalPath(c.slug, c.category_number),
    }));

  const brandMatches = meta.brands
    .filter((b) => normalizeHyphenSpace(b.name).includes(normalizeHyphenSpace(parsed.normalized || q)))
    .slice(0, 2)
    .map((b) => ({
      id: b.id,
      name: b.name,
      href: `/search?q=${encodeURIComponent(b.name)}`,
    }));

  const { rows: prodRows } = await pool.query(
    `SELECT p.id, p.name, p.brand, b.name AS brand_name, p.slug, p.code, p.price_paise,
            COALESCE(
              (SELECT MIN(o.price_paise::bigint + o.shipping_paise) FROM variant v JOIN purchasable_offer o ON o.variant_id = v.id WHERE v.product_id = p.id),
              p.price_paise::bigint
            ) AS effective_price,
            (SELECT row_to_json(m) FROM (
               SELECT key_400, key_800, key_1600, alt_text, is_placeholder
               FROM product_media pm WHERE pm.product_id = p.id ORDER BY sort_order ASC LIMIT 1
             ) m) AS cover_media
     FROM product p
     LEFT JOIN brand b ON b.id = p.brand_id
     WHERE p.status = 'Live'
       AND NOT EXISTS (SELECT 1 FROM product_redirect r WHERE r.source = p.id)
       AND (
         ($1 <> '' AND p.search_text @@ to_tsquery('simple', $1))
         OR ($2 <> '' AND p.search_compact LIKE $2)
         OR strpos(p.search_norm, $3) > 0
       )
     ORDER BY
       CASE WHEN $4 <> '' AND (
         regexp_replace(lower(COALESCE(p.mpn,'')), '[^a-z0-9]+', '', 'g') = $4
         OR p.search_compact LIKE $2
       ) THEN 0 ELSE 1 END,
       p.name ASC
     LIMIT 4`,
    [
      parsed.tsQueryString || "",
      compactLike,
      normalizeHyphenSpace(parsed.normalized || q),
      parsed.compactQuery || "",
    ],
  );

  const products = prodRows.map((p) => {
    const cover = resolveCover(p, p.cover_media);
    return {
      id: p.id,
      name: p.name,
      brand: p.brand_name || p.brand || "",
      price_paise: Number(p.effective_price ?? p.price_paise ?? 0),
      thumbnail: cover.src,
      href: productCanonicalPath(p.slug, p.code),
    };
  });

  // Up to 4 suggested search phrases derived cleanly from matching log queries + categories/brands/products
  const querySet = new Set();
  const { rows: logSuggest } = await pool.query(
    `SELECT normalized_query, COUNT(*)::int AS cnt
     FROM search_query_log
     WHERE normalized_query LIKE $1 AND result_count > 0
     GROUP BY normalized_query
     ORDER BY cnt DESC LIMIT 4`,
    [like],
  );
  for (const l of logSuggest) querySet.add(l.normalized_query);
  for (const c of catMatches) querySet.add(c.name.toLowerCase());
  for (const b of brandMatches) querySet.add(b.name.toLowerCase());
  for (const p of products) {
    if (querySet.size < 4) querySet.add(p.name.slice(0, 60));
  }

  return {
    queries: Array.from(querySet).slice(0, 4),
    categories: catMatches,
    brands: brandMatches,
    products,
    popularSearches: [],
  };
}

export async function recordProductView(productId) {
  try {
    await pool.query(
      `INSERT INTO product_stat_daily (product_id, stat_date, views, add_to_cart)
       VALUES ($1, CURRENT_DATE, 1, 0)
       ON CONFLICT (product_id, stat_date)
       DO UPDATE SET views = product_stat_daily.views + 1`,
      [productId],
    );
  } catch {
    // Non-blocking telemetry
  }
}

export async function recordProductAddToCart(productId, qty = 1) {
  try {
    await pool.query(
      `INSERT INTO product_stat_daily (product_id, stat_date, views, add_to_cart)
       VALUES ($1, CURRENT_DATE, 0, $2)
       ON CONFLICT (product_id, stat_date)
       DO UPDATE SET add_to_cart = product_stat_daily.add_to_cart + $2`,
      [productId, Math.max(1, Number(qty) || 1)],
    );
  } catch {
    // Non-blocking telemetry
  }
}

export async function recordSearchClick(eventId, productId) {
  try {
    if (eventId && productId) {
      await pool.query(
        "UPDATE search_query_log SET clicked_product_id = $2 WHERE id = $1 AND clicked_product_id IS NULL",
        [eventId, productId],
      );
    }
  } catch {
    // Non-blocking telemetry
  }
}
