"use client";

import Link from "next/link";
import { DesktopHeaderActions } from "./components/desktop-header-actions";
import { useViewer } from "./components/cart-provider";
import { SearchForm } from "./search-form";

export function ShopHeader({
  home = false,
  query = "",
}: {
  home?: boolean;
  query?: string;
}) {
  const { siteName, logoPath } = useViewer();
  return (
    <header className="shopbar">
      <Link className="wordmark" href="/" aria-label={`${siteName} home`}>
        <img
          src={logoPath}
          alt=""
          width={24}
          height={24}
          className="wordmark-logo"
        />
        {siteName === "FolioSupply" ? (
          <span>
            Folio<em>Supply</em>
          </span>
        ) : (
          <span>{siteName}</span>
        )}
      </Link>
      <SearchForm home={home} query={query} />
      <DesktopHeaderActions />
    </header>
  );
}
