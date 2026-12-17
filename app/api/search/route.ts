import { NextResponse } from "next/server";
import {
  checkSearchRateLimit,
  getAutocompleteSuggestions,
  searchProductsWithFacets,
} from "../../../lib/search-engine.mjs";

function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for") || "";
  return fwd.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "127.0.0.1";
}

function parseFacetQueryParams(searchParams: URLSearchParams) {
  const q = (searchParams.get("q") || "").trim().slice(0, 100);
  const categoryRaw = searchParams.get("category") || "";
  const categoryNumber = /^\d+$/.test(categoryRaw) ? Number(categoryRaw) : null;
  const categoryId = /^[0-9a-f-]{36}$/i.test(searchParams.get("categoryId") || "")
    ? searchParams.get("categoryId")
    : null;

  const brands = (searchParams.get("brand") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const origins = (searchParams.get("origin") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const minPriceRaw = searchParams.get("min_price") || "";
  const maxPriceRaw = searchParams.get("max_price") || searchParams.get("budget") || "";
  const priceMin = /^\d+$/.test(minPriceRaw) ? Number(minPriceRaw) : null;
  const priceMax = /^\d+$/.test(maxPriceRaw) ? Number(maxPriceRaw) : null;
  const inStockOnly = searchParams.get("in_stock") === "1" || searchParams.get("in_stock") === "true";
  const sort = searchParams.get("sort") || "relevance";
  const page = Math.max(1, Number(searchParams.get("page") || 1) || 1);

  const dynamicSpecs: Record<
    string,
    { kind: "set"; values: string[] } | { kind: "range"; min: number | null; max: number | null } | { kind: "bool" }
  > = {};

  for (const [k, rawVal] of searchParams.entries()) {
    const val = rawVal.trim();
    if (!val) continue;
    let specName = "";
    if (k.startsWith("f_")) {
      specName = k.slice(2);
    } else if (
      !["q", "category", "categoryId", "brand", "origin", "min_price", "max_price", "budget", "in_stock", "sort", "page", "facets", "mode", "log", "colour", "capacity"].includes(k)
    ) {
      specName = k;
    }
    if (!specName) continue;

    if (val === "true" || val === "yes") {
      dynamicSpecs[specName] = { kind: "bool" };
    } else if (/^\d+(?:\.\d+)?-\d+(?:\.\d+)?$/.test(val)) {
      const [lo, hi] = val.split("-").map(Number);
      dynamicSpecs[specName] = { kind: "range", min: lo, max: hi };
    } else {
      dynamicSpecs[specName] = {
        kind: "set",
        values: val.split(",").map((s) => s.trim()).filter(Boolean),
      };
    }
  }

  return {
    q,
    categoryId,
    categoryNumber,
    brands,
    origins,
    priceMin,
    priceMax,
    inStockOnly,
    dynamicSpecs,
    sort,
    page,
  };
}

export async function GET(request: Request) {
  const started = performance.now();
  const ip = clientIp(request);
  if (!checkSearchRateLimit(ip, 180)) {
    return NextResponse.json(
      { error: "Too many search requests. Please wait a moment." },
      { status: 429 },
    );
  }

  const { searchParams } = new URL(request.url);
  if (searchParams.get("facets") === "1") {
    const opts = parseFacetQueryParams(searchParams);
    const data = await searchProductsWithFacets({
      ...opts,
      pageSize: 24,
      logSearchEvent: searchParams.get("log") === "1",
    });
    const elapsedMs = Math.round(performance.now() - started);
    return NextResponse.json(
      { ...data, serverTimeMs: elapsedMs },
      { headers: { "X-Search-Time-Ms": String(elapsedMs) } },
    );
  }

  const q = (searchParams.get("q") || "").trim().slice(0, 100);
  const auto = await getAutocompleteSuggestions(q);
  const elapsedMs = Math.round(performance.now() - started);
  return NextResponse.json(
    { ...auto, serverTimeMs: elapsedMs },
    { headers: { "X-Search-Time-Ms": String(elapsedMs) } },
  );
}
