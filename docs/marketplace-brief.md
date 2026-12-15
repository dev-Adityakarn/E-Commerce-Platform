# Marketplace foundation

The first customer question is “Which seller has this edition, and what will I pay to receive it?” The product page answers for delivery to Bengaluru. Folio Supply, its notebook editions, sellers, inventory and delivery estimates are fictional local fixtures. The art is a CSS illustration of the selected cover. No carrier, tax, payment or location service is connected.

## Boundaries

A single Next.js App Router application reads PostgreSQL on every product request. Catalog owns product copy and colour variants. Seller identifies the independent merchant and its first- or third-party status. Offer belongs to one seller and variant and owns its seller-scoped SKU, condition, integer INR paise price, shipping fee and transit-day range. Warehouse belongs to a seller. Stock counts one offer in one warehouse. Composite foreign keys enforce seller ownership across both references. Availability sums all warehouse rows. Zero stock suppresses delivery estimates. Delivered price is item plus flat shipping. The displayed price is a demo retail price with no additional charges modeled.

The read model joins these boundaries for the storefront. Selection stays in the browser and defaults to the store when switching editions. There is no public write route. The local fixture command controls exactly one merchant SKU and warehouse in a transaction. It uses development database access, not a seller login. Production credentials, tenant authorization, order placement and fulfillment remain future work.

## Composition decision

Considered a wide catalog-style hero followed by a full-width comparison and a two-column product plate with offers beside it. Chose the latter to put prices alongside the edition on desktop. On narrow screens a shallow illustration precedes the comparison. Native radio groups support arrow keys, visible focus, and full-row tapping. Type, spacing, paper and ink colours, rules, price alignment and states live in app/style.css. English interface strings and INR formatting live in lib/en.ts. Catalog copy is seeded in English.

## Checkout boundary

A signed guest cookie identifies a random session. The database stores its SHA-256 digest as the owner. Server Actions derive ownership from the cookie for each mutation. The browser submits offer choices and a checkout quote fingerprint. Server code reloads item and shipping prices from PostgreSQL. Shipping is per unit in the demo. A changed quote requires a fresh review.

Basket and basket_line persist the open cart. A partial unique index limits each owner to one open basket. Checkout locks the basket, reads and locks offers in stable order, then locks warehouse rows by warehouse ID. Reservation records and corresponding inventory deductions commit in the same transaction as purchase, seller_order and purchase_line. Each seller order owns immutable product and price snapshots. A simulated decline rolls back all tentative reservations and order rows. Replaying the closed basket ID returns its original purchase for the same owner. The confirmation query checks ownership before returning any lines.

This synchronous local payment simulation deliberately has no external authorization, expiry timer, capture callback, invoice numbering or ledger posting. Checkout mutations require a loopback demo database. Remote deployment needs a separate identity, security and operations review.

## Fulfillment and synthetic accounting

A server-owned staff account maps to a role and seller. The database query checks account enablement, seller ownership and seller kind on reads and transitions. Platform administrators have their own account. A one-time database grant bootstraps a separately signed staff cookie. Stage updates compare the current stage atomically. Each seller order carries a unique database-generated invoice number. Buyer ownership is checked before reading shipment state and purchased invoice lines.

An isolated finance fixture snapshots units, unit paise and synthetic basis points. Its event version serializes payment and refund commands per sale. Every event carries a stable key. Reuse validates its original payload and version; a different command with a stale version fails. One journal row per affected seller contains signed cash, own revenue, commission and payable legs. A database check requires each row to sum to zero. Write triggers prohibit updates, deletes and truncation of event, journal and fixture item history. Refunds append inverse entries. This fixture assumes no shipping, tax, discounts, payout or other fees. It is separate from customer checkout and has no transfer capability.

## Order accounting and catalog publication

The order, allocated inventory, payment event and seller journal rows commit together. The migration opens the same journal for earlier persisted purchases using their stored line prices and current demo seller classification. Seller postings distinguish cash, own revenue, commission, payable, simulated disbursement and recovery. The refund identity is the order line and the number of units already refunded at review time. Order locking serializes requests; identical submissions reuse one event. Payout and refund operations share that lock. A pre-payout refund reduces the outstanding payable; after simulated disbursement it debits a recovery balance. This demo stops before collecting that balance.

The catalog employee owns first-party drafts. A separate moderator approves submitted attributes and explicitly publishes. Server-side role checks and row locks guard transitions. Unpublished drafts stay outside the customer catalog. Notebook attributes are stored per product; the home shelf searches persisted catalog data and derives its starting delivered price from in-stock offers.

## Data-defined category templates and seller offers

A category points to an existing parent. A recursive query unions required attribute names along the category's ancestry. Administrators create shared products and stable variant IDs after server-side validation; seller accounts only supply their own commercial terms. Existing notebook templates and orders remain valid. Category pages include published offers in descendants, and product pages group competing offers on the shared product.

Seller, variant and merchant SKU stay fixed across offer revisions. Moderator approval revalidates the canonical attributes and atomically creates the live offer, its seller-owned warehouse stock and a moderation audit entry. Review actions lock the draft and require its current revision. Return reasons and earlier revisions remain in append-only audit records. Bulk imports reserve a seller-scoped row key and write each accepted draft in one transaction. Independent row commits allow repair without redoing successful work.
