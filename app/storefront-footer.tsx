import Link from "next/link";

export type FooterCategory = {
  id: string;
  name: string;
  href?: string;
};

type FooterLinkItem = {
  label: string;
  href?: string;
  external?: boolean;
};

type FooterColumn = {
  id: string;
  heading: string;
  items: FooterLinkItem[];
};

type SocialItem = {
  id: "facebook" | "x" | "youtube" | "instagram";
  label: string;
  href?: string;
};

type UtilityItem = {
  id: "seller" | "advertise" | "gift" | "help";
  label: string;
  href?: string;
};

const FOOTER_CONFIG = {
  about: {
    id: "sf-about",
    heading: "ABOUT",
    items: [
      { label: "Contact Us" },
      { label: "About Us" },
      { label: "Careers" },
      { label: "FolioSupply Stories" },
      { label: "Press" },
      { label: "Corporate Information" },
    ] as FooterLinkItem[],
  },
  fallbackCategories: [
    { label: "Drinkware" },
    { label: "Table lighting" },
    { label: "Travel bags" },
  ] as FooterLinkItem[],
  help: {
    id: "sf-help",
    heading: "HELP",
    items: [
      { label: "Payments" },
      { label: "Shipping" },
      { label: "Cancellation & Returns" },
      { label: "FAQ" },
    ] as FooterLinkItem[],
  },
  policy: {
    id: "sf-policy",
    heading: "CONSUMER POLICY",
    items: [
      { label: "Cancellation & Returns" },
      { label: "Terms Of Use" },
      { label: "Security" },
      { label: "Privacy" },
      { label: "How we rank search results", href: "/how-we-rank-search-results" },
      { label: "Sitemap", href: "/sitemap.xml", external: true },
      { label: "Grievance Redressal" },
    ] as FooterLinkItem[],
  },
  mailLines: [
    "FolioSupply mailing address",
    "is not yet published.",
  ],
  officeLines: [
    "Registered office address,",
    "CIN, and telephone details",
    "are not yet published.",
  ],
  social: [
    { id: "facebook", label: "Facebook" },
    { id: "x", label: "X" },
    { id: "youtube", label: "YouTube" },
    { id: "instagram", label: "Instagram" },
  ] as SocialItem[],
  utilities: [
    { id: "seller", label: "Become a Seller" },
    { id: "advertise", label: "Advertise" },
    { id: "gift", label: "Gift Cards" },
    { id: "help", label: "Help Center" },
  ] as UtilityItem[],
  copyright: "© 2026 FolioSupply",
};

function SocialIcon({ id }: { id: SocialItem["id"] }) {
  switch (id) {
    case "facebook":
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="9.5" />
          <path d="M14.2 8.2h-1.6c-.9 0-1.4.6-1.4 1.5V11h2.8l-.4 2.5h-2.4v6.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "x":
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" focusable="false">
          <path d="M4.5 4.5h3.6l11.4 15h-3.6L4.5 4.5Z" strokeLinejoin="round" />
          <path d="M19.2 4.5 13 11.4M10.8 13.8 4.8 19.5" strokeLinecap="round" />
        </svg>
      );
    case "youtube":
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" focusable="false">
          <rect x="2.8" y="5.5" width="18.4" height="13" rx="3.5" />
          <path d="M10.2 9.4 15 12l-4.8 2.6V9.4Z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "instagram":
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" focusable="false">
          <rect x="3.2" y="3.2" width="17.6" height="17.6" rx="4.5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
  }
}

function UtilityIcon({ id }: { id: UtilityItem["id"] }) {
  switch (id) {
    case "seller":
      return (
        <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" focusable="false">
          <path d="M3 8.2V16.5h14V8.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M2.2 8.2 3.8 3.5h12.4l1.6 4.7c0 1.2-1 2.1-2.2 2.1-.9 0-1.7-.5-2-1.3-.3.8-1.1 1.3-2 1.3s-1.7-.5-2-1.3c-.3.8-1.1 1.3-2 1.3-.9 0-1.7-.5-2-1.3-.3.8-1.1 1.3-2 1.3-1.2 0-1.4-.9-1.4-2.1Z" strokeLinejoin="round" />
          <path d="M8 16.5v-4.2h4v4.2" strokeLinejoin="round" />
        </svg>
      );
    case "advertise":
      return (
        <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" focusable="false">
          <path d="M3.2 16.8 11.4 8.6" strokeLinecap="round" />
          <path d="m13 3.2.8 2.4 2.4.8-2.4.8-.8 2.4-.8-2.4-2.4-.8 2.4-.8.8-2.4Z" strokeLinejoin="round" />
          <path d="M16.4 11.2v2.4M15.2 12.4h2.4" strokeLinecap="round" />
        </svg>
      );
    case "gift":
      return (
        <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" focusable="false">
          <rect x="2.8" y="7.5" width="14.4" height="3" rx="0.7" />
          <path d="M4 10.5v6.2h12v-6.2M10 7.5v9.2" strokeLinejoin="round" />
          <path d="M10 7.5H6.8a1.9 1.9 0 1 1 1.9-1.9c0 1.1 1.3 1.9 1.3 1.9Zm0 0h3.2a1.9 1.9 0 1 0-1.9-1.9c0 1.1-1.3 1.9-1.3 1.9Z" strokeLinejoin="round" />
        </svg>
      );
    case "help":
      return (
        <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" focusable="false">
          <circle cx="10" cy="10" r="7.5" />
          <path d="M7.9 7.8a2.2 2.2 0 1 1 3.3 1.9c-.8.4-1.2.9-1.2 1.8v.4" strokeLinecap="round" />
          <circle cx="10" cy="14.4" r="0.8" fill="currentColor" stroke="none" />
        </svg>
      );
  }
}

export function StorefrontFooter({
  categories = [],
}: {
  categories?: FooterCategory[];
}) {
  const categoryItems: FooterLinkItem[] =
    categories.length > 0
      ? [
          ...categories.slice(0, 5).map((c) => ({
            label: c.name,
            href: c.href || "/categories",
          })),
          { label: "View all categories", href: "/categories" },
        ]
      : [...FOOTER_CONFIG.fallbackCategories, { label: "View all categories", href: "/categories" }];

  const navColumns: FooterColumn[] = [
    FOOTER_CONFIG.about,
    {
      id: "sf-categories",
      heading: "CATEGORIES",
      items: categoryItems,
    },
    FOOTER_CONFIG.help,
    FOOTER_CONFIG.policy,
  ];

  return (
    <footer className="sf-footer" aria-label="Storefront footer">
      <div className="sf-footer-upper">
        {navColumns.map((col) => (
          <nav
            key={col.id}
            className="sf-footer-col"
            aria-labelledby={col.id}
          >
            <h2 id={col.id} className="sf-footer-heading">
              {col.heading}
            </h2>
            <ul className="sf-footer-list">
              {col.items.map((item) => (
                <li key={item.label}>
                  {item.href ? (
                    item.external ? (
                      <a className="sf-footer-link" href={item.href}>
                        {item.label}
                      </a>
                    ) : (
                      <Link className="sf-footer-link" href={item.href}>
                        {item.label}
                      </Link>
                    )
                  ) : (
                    <span className="sf-footer-text-item">{item.label}</span>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}

        <div className="sf-footer-col sf-footer-mail">
          <h2 className="sf-footer-heading">Mail Us:</h2>
          <address className="sf-footer-address">
            {FOOTER_CONFIG.mailLines.map((line, i) => (
              <span key={i} className="sf-footer-line">
                {line}
              </span>
            ))}
          </address>

          <h2 className="sf-footer-heading sf-footer-social-heading">Social:</h2>
          <div className="sf-footer-social" aria-label="Social media">
            {FOOTER_CONFIG.social.map((item) =>
              item.href ? (
                <a
                  key={item.id}
                  href={item.href}
                  className="sf-social-link"
                  aria-label={item.label}
                >
                  <SocialIcon id={item.id} />
                </a>
              ) : (
                <span
                  key={item.id}
                  className="sf-social-item"
                  role="img"
                  aria-label={`${item.label} (not yet connected)`}
                  title={`${item.label} (not yet connected)`}
                >
                  <SocialIcon id={item.id} />
                </span>
              )
            )}
          </div>
        </div>

        <div className="sf-footer-col sf-footer-office">
          <h2 className="sf-footer-heading">Registered Office Address:</h2>
          <address className="sf-footer-address">
            {FOOTER_CONFIG.officeLines.map((line, i) => (
              <span key={i} className="sf-footer-line">
                {line}
              </span>
            ))}
          </address>
        </div>
      </div>

      <div className="sf-footer-lower">
        <div className="sf-footer-lower-inner">
          {FOOTER_CONFIG.utilities.map((item) =>
            item.href ? (
              <Link key={item.id} href={item.href} className="sf-utility-link">
                <span className="sf-utility-icon">
                  <UtilityIcon id={item.id} />
                </span>
                <span>{item.label}</span>
              </Link>
            ) : (
              <span key={item.id} className="sf-utility-item">
                <span className="sf-utility-icon">
                  <UtilityIcon id={item.id} />
                </span>
                <span>{item.label}</span>
              </span>
            )
          )}
          <span className="sf-copyright">{FOOTER_CONFIG.copyright}</span>
        </div>
      </div>
    </footer>
  );
}
