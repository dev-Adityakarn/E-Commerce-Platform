import "./design-preview.css";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  getFooterCategories,
  getHomeCategorySections,
  getHomeMerchandisingData,
} from "../../lib/catalog-read.mjs";
import { getActorContext } from "../../lib/rbac.mjs";
import { getSiteName, SITE_LOGO_PATH } from "../../lib/site-config.mjs";
import {
  DesignPreviewClient,
  type PreviewBannerSlide,
  type PreviewCategoryGroup,
  type PreviewStripItem,
} from "./design-preview-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Design Preview (Local Dev Only)",
  robots: { index: false, follow: false },
};

export default async function DesignPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; strip?: string; screenshot?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  const actor = await getActorContext();
  if (!actor) {
    redirect("/login?next=/design-preview");
  }

  if (!actor.isStaff) {
    return (
      <main
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          background: "#ffffff",
        }}
      >
        <div
          style={{
            maxWidth: 460,
            width: "100%",
            textAlign: "center",
            border: "1px solid #cbd5e1",
            borderRadius: 12,
            padding: 24,
          }}
        >
          <h1 style={{ marginTop: 0, fontSize: 22 }}>403 — Access denied</h1>
          <p style={{ color: "#526077", fontSize: 14, lineHeight: 1.5 }}>
            Your account ({actor.account.email}) does not have admin staff access to preview design mockups.
          </p>
          <Link
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              height: 40,
              padding: "0 16px",
              borderRadius: 8,
              background: "#174ed8",
              color: "#ffffff",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            Return to storefront
          </Link>
        </div>
      </main>
    );
  }

  const sp = await searchParams;
  const view =
    sp.view === "1a" || sp.view === "1b" || sp.view === "category" || sp.view === "states"
      ? sp.view
      : "1b";
  const hideToolbar = sp.screenshot === "1";

  const [sections, merchandising, footerCats] = await Promise.all([
    getHomeCategorySections(),
    getHomeMerchandisingData(),
    getFooterCategories(),
  ]);

  const stripItems: PreviewStripItem[] = (merchandising.stripItems || []).map(
    (s: { id: string; label: string; icon: string; href: string }) => {
      const cleanHref = String(s.href || "");
      const slugMatch = cleanHref.match(/^\/categories\/([^/]+)/);
      return {
        id: s.id,
        label: s.label,
        icon: s.icon || "Folder",
        href: cleanHref,
        slug: slugMatch ? slugMatch[1] : s.label.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      };
    },
  );

  const bannerSlides: PreviewBannerSlide[] = (merchandising.carouselSlides || []).map(
    (s: {
      id: string;
      slide_type: string;
      alt_text: string;
      desktopSrc: string;
      mobileSrc: string;
      right_alt_text?: string;
      rightSrc?: string;
      sponsored?: boolean;
      right_sponsored?: boolean;
    }) => ({
      id: s.id,
      slide_type: s.slide_type === "pair" ? "pair" : "big",
      alt_text: s.alt_text,
      desktopSrc: s.desktopSrc,
      mobileSrc: s.mobileSrc,
      right_alt_text: s.right_alt_text,
      rightSrc: s.rightSrc,
      sponsored: s.sponsored,
      right_sponsored: s.right_sponsored,
    }),
  );

  return (
    <DesignPreviewClient
      siteName={getSiteName()}
      logoPath={SITE_LOGO_PATH}
      firstName={actor.account.firstName || ""}
      stripItems={stripItems}
      categorySections={sections as PreviewCategoryGroup[]}
      bannerSlides={bannerSlides}
      footerCategories={footerCats}
      initialView={view}
      initialStripSlug={sp.strip || "for-you"}
      initialHideToolbar={hideToolbar}
    />
  );
}
