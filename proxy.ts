import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  findVisibleAncestorPath,
  isCategoryChainVisible,
} from "./lib/catalog-read.mjs";
import {
  categoryCanonicalPath,
  isValidProductCode,
  productCanonicalPath,
} from "./lib/category-slugs.mjs";
import { pool } from "./lib/db.mjs";
import { isIndexingEnabled } from "./lib/site-config.mjs";

function applyIndexingHeader(res: NextResponse) {
  if (!isIndexingEnabled()) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return res;
}

function redirect301(request: NextRequest, pathname: string, search = "") {
  const target = new URL(pathname + search, request.url);
  return applyIndexingHeader(NextResponse.redirect(target, 301));
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Always preserve static/API/system endpoints without DB lookup
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/work") ||
    pathname === "/favicon.ico" ||
    pathname === "/icon.svg" ||
    pathname === "/logo.svg" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml"
  ) {
    return applyIndexingHeader(NextResponse.next());
  }

  // Strip trailing slash & lowercase public routes (301 single-hop if different)
  const noSlash = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const normalizedPath = noSlash.toLowerCase();

  try {
    if (normalizedPath.startsWith("/categories/")) {
      const rest = normalizedPath.slice("/categories/".length);
      const parts = rest.split("/").filter(Boolean);

      if (parts.length === 2 && /^\d+$/.test(parts[1])) {
        const num = Number(parts[1]);
        const {
          rows: [cat],
        } = await pool.query(
          "SELECT id, slug, category_number, parent, visible, deleted_at FROM market_category WHERE category_number = $1",
          [num],
        );
        if (cat) {
          if (!cat.visible || cat.deleted_at || !(await isCategoryChainVisible(pool, cat.id))) {
            const dest = await findVisibleAncestorPath(pool, cat.parent);
            return redirect301(request, dest);
          }
          const canonical = categoryCanonicalPath(cat.slug, cat.category_number);
          if (pathname !== canonical) {
            return redirect301(request, canonical, search);
          }
          return applyIndexingHeader(NextResponse.next());
        }
        // Check historical category_redirect by source_number
        const {
          rows: [redir],
        } = await pool.query(
          "SELECT target_category_id FROM category_redirect WHERE source_number = $1 ORDER BY created_at DESC LIMIT 1",
          [num],
        );
        if (redir) {
          const dest = await findVisibleAncestorPath(pool, redir.target_category_id);
          return redirect301(request, dest);
        }
      }

      if (parts.length === 1) {
        const token = parts[0];
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(token);
        const {
          rows: [direct],
        } = isUuid
          ? await pool.query(
              "SELECT id, slug, category_number, parent, visible, deleted_at FROM market_category WHERE id = $1::uuid",
              [token],
            )
          : await pool.query(
              "SELECT id, slug, category_number, parent, visible, deleted_at FROM market_category WHERE lower(slug) = $1 AND deleted_at IS NULL ORDER BY level ASC LIMIT 1",
              [token],
            );

        if (direct) {
          const allVis =
            direct.visible &&
            !direct.deleted_at &&
            (await isCategoryChainVisible(pool, direct.id));
          const dest = allVis
            ? categoryCanonicalPath(direct.slug, direct.category_number)
            : await findVisibleAncestorPath(pool, direct.parent);
          return redirect301(request, dest, search);
        }

        const {
          rows: [redir],
        } = isUuid
          ? await pool.query(
              "SELECT target_category_id FROM category_redirect WHERE source_legacy_id = $1::uuid ORDER BY created_at DESC LIMIT 1",
              [token],
            )
          : await pool.query(
              "SELECT target_category_id FROM category_redirect WHERE lower(source_slug) = $1 ORDER BY created_at DESC LIMIT 1",
              [token],
            );
        if (redir) {
          const dest = await findVisibleAncestorPath(pool, redir.target_category_id);
          return redirect301(request, dest);
        }
      }
    }

    if (normalizedPath.startsWith("/products/")) {
      const rest = normalizedPath.slice("/products/".length);
      const parts = rest.split("/").filter(Boolean);

      if (parts.length === 2 && isValidProductCode(parts[1])) {
        const {
          rows: [prod],
        } = await pool.query(
          `SELECT p.id, p.slug, p.code, p.status,
             c.slug AS cat_slug, c.category_number AS cat_number,
             c.parent AS cat_parent, c.visible AS cat_visible, c.deleted_at AS cat_deleted_at
           FROM product p
           LEFT JOIN market_category c ON c.id = p.primary_category_id
           WHERE p.code = $1`,
          [parts[1]],
        );
        if (prod) {
          if (prod.status === "Archived") {
            const dest =
              prod.cat_visible && !prod.cat_deleted_at && prod.cat_number
                ? categoryCanonicalPath(prod.cat_slug, prod.cat_number)
                : await findVisibleAncestorPath(pool, prod.cat_parent);
            return redirect301(request, dest);
          }
          if (prod.status === "Live") {
            const canonical = productCanonicalPath(prod.slug, prod.code);
            if (pathname !== canonical) {
              return redirect301(request, canonical, search);
            }
          }
          return applyIndexingHeader(NextResponse.next());
        }
      }

      // Single-hop resolution for legacy product IDs, product_redirect aliases, and product_url_redirect paths
      const targetCodeQuery = async (productId: string, variantParam: string | null) => {
        // Resolve product_redirect if chained cleanly in SQL CTE
        const {
          rows: [resolved],
        } = await pool.query(
          `WITH RECURSIVE alias_walk AS (
             SELECT $1::text AS pid, 0 AS depth
             UNION ALL
             SELECT r.target, w.depth + 1
             FROM product_redirect r JOIN alias_walk w ON w.pid = r.source
             WHERE w.depth < 5
           )
           SELECT p.id, p.slug, p.code, p.status,
             c.slug AS cat_slug, c.category_number AS cat_number,
             c.parent AS cat_parent, c.visible AS cat_visible, c.deleted_at AS cat_deleted_at
           FROM alias_walk w
           JOIN product p ON p.id = w.pid
           LEFT JOIN market_category c ON c.id = p.primary_category_id
           ORDER BY w.depth DESC LIMIT 1`,
          [productId],
        );
        if (!resolved) return null;

        if (resolved.status === "Archived") {
          const dest =
            resolved.cat_visible && !resolved.cat_deleted_at && resolved.cat_number
              ? categoryCanonicalPath(resolved.cat_slug, resolved.cat_number)
              : await findVisibleAncestorPath(pool, resolved.cat_parent);
          return redirect301(request, dest);
        }

        const params = new URLSearchParams(search);
        if (variantParam && resolved.id !== productId) {
          const mapped = (
            await pool.query(
              `SELECT b.id FROM variant a
               JOIN variant b ON b.product_id = $2 AND b.colour = a.colour AND b.capacity_ml IS NOT DISTINCT FROM a.capacity_ml
               WHERE a.product_id = $1 AND a.id = $3`,
              [productId, resolved.id, variantParam],
            )
          ).rows[0];
          if (mapped) params.set("variant", mapped.id);
        }
        const qs = params.toString() ? `?${params.toString()}` : "";
        return redirect301(
          request,
          productCanonicalPath(resolved.slug, resolved.code),
          qs,
        );
      };

      if (parts.length === 1) {
        const legacyRes = await targetCodeQuery(
          decodeURIComponent(parts[0]),
          request.nextUrl.searchParams.get("variant"),
        );
        if (legacyRes) return legacyRes;
      }

      const {
        rows: [urlRedir],
      } = await pool.query(
        "SELECT product_id FROM product_url_redirect WHERE source_path = $1",
        [normalizedPath],
      );
      if (urlRedir) {
        const urlRes = await targetCodeQuery(urlRedir.product_id, null);
        if (urlRes) return urlRes;
      }
    }

    if (pathname !== normalizedPath && pathname !== "/") {
      return redirect301(request, normalizedPath, search);
    }
  } catch {
    // Allow fallback to standard Next route handlers if DB unavailable during build
  }

  return applyIndexingHeader(NextResponse.next());
}

export const config = {
  matcher: [
    "/((?!_next/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|css|js|ico)$).*)",
  ],
};
