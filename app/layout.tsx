import "./tokens.css";
import "./style.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { getImageBaseUrl } from "../lib/site-config.mjs";
import { getViewerState } from "../lib/viewer.mjs";
import { CartProvider } from "./components/cart-provider";
import { MobileBottomNav } from "./components/mobile-bottom-nav";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export async function generateMetadata(): Promise<Metadata> {
  const viewer = await getViewerState();
  return {
    title: {
      default: viewer.siteName,
      template: `%s | ${viewer.siteName}`,
    },
    robots: {
      index: viewer.indexingEnabled,
      follow: viewer.indexingEnabled,
    },
    description:
      "Compare products, manufacturers, and delivered prices across India.",
  };
}

export default async function Layout({ children }: { children: ReactNode }) {
  const viewer = await getViewerState();
  const imgOrigin = getImageBaseUrl();
  return (
    <html lang="en-IN">
      <head>
        {imgOrigin ? (
          <>
            <link rel="dns-prefetch" href={imgOrigin} />
            <link rel="preconnect" href={imgOrigin} />
          </>
        ) : null}
      </head>
      <body>
        <CartProvider
          initialAccount={viewer.account}
          initialCartCount={viewer.cartCount}
          siteName={viewer.siteName}
          logoPath={viewer.logoPath}
        >
          {children}
          <MobileBottomNav />
        </CartProvider>
      </body>
    </html>
  );
}
