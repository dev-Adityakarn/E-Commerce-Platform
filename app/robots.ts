import type { MetadataRoute } from "next";
import { siteUrl } from "../lib/seo";
import { isIndexingEnabled } from "../lib/site-config.mjs";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  if (!isIndexingEnabled()) {
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
      sitemap: siteUrl("/sitemap.xml"),
    };
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/work",
        "/api",
        "/cart",
        "/account",
        "/orders",
        "/login",
        "/sign-up",
        "/forgot-password",
        "/reset-password",
        "/search",
        "/*?*sort=",
        "/*?*colour=",
        "/*?*budget=",
        "/*?*capacity=",
        "/*?*q=",
        "/*?*f_",
      ],
    },
    sitemap: siteUrl("/sitemap.xml"),
  };
}
