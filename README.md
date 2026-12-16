# E-Commerce Platform

A modern, multi-category, multi-vendor e-commerce marketplace.

## Core Applications

- Customer Storefront
- Seller Dashboard
- Super Admin Dashboard

## Business Model

- First-party retail sales
- Independent third-party sellers
- Configurable commission-based marketplace

## Development Status

Under active development using OpenAI Codex.

## Run the local product slice

Use Node 24, npm and a non-root OS account. From the repository root:

```sh
npm ci
npm run db:local
```

Keep that terminal open. The helper starts a persistent PostgreSQL cluster on loopback port 55432 with a generated password in the ignored .local directory. The app reads that local credential automatically. With a separately provisioned local database named folio_demo, export DATABASE_URL for both the app and CLI processes. See .env.example for the URL shape. In another terminal:

```sh
npm run db:setup
npm run dev -- --hostname 127.0.0.1
```

Visit http://127.0.0.1:3000/ or /products/field-notes. Setup applies the numbered migration and deterministic fixtures once in a transaction. Re-running preserves local changes. Stop the app with Ctrl-C before starting production on the same port.

```sh
npm run lint
npm run build
npm run typecheck
npm start -- --hostname 127.0.0.1
```

With the production server and a seeded local database running, use another terminal for `npm test`. Install Chromium or set CHROMIUM_PATH to its executable (default /usr/bin/chromium). The suite expects original fixture values, checks constraints, switches variants and sellers, mutates Paper & Pencil, reloads the browser and restores its original values. Test captures go to .local/screens unless SCREENSHOT_DIR is set. Run against an isolated development database without concurrent writers.

To repeat the change by hand, run `npm run demo:update -- 76825 7`, reload, and select Paper & Pencil on Moss. Delivered price becomes ₹807.25 with seven units. Restore with `npm run demo:update -- 79950 4`. The CLI accepts item paise and warehouse quantity. See docs/marketplace-brief.md and docs/progress.md.

## Mixed-seller test checkout

Start the local DB helper from this revision to generate the session signing key, or supply CART_SESSION_SECRET from a private environment when running a separate database. Use COOKIE_HTTPS=true on HTTPS. From the product page, add one store offer, continue shopping, select an independent seller and add a second item. Review the delivered total and place a simulated order. Decline preserves the cart and releases all tentative allocations. A successful receipt groups the purchased items by seller. The browser keeps an HttpOnly signed session cookie for 30 days. Clearing it loses access to this guest cart and its receipts.

For repeatable destructive integration checks use a **fresh disposable copy** with a separate database directory and port. From that copy, run npm ci and export these values in each terminal:

```sh
export DEMO_PG_PORT=55433
export DATABASE_URL=postgresql://folio@127.0.0.1:55433/folio_demo
export TEST_URL=http://127.0.0.1:3012
```

1. Run `npm run db:local` and leave it running.
2. Run `npm run db:setup && npm run build && npm start -- --hostname 127.0.0.1 --port 3012`.
3. Run `npm test` first, then `DISPOSABLE_CHECKOUT_DB=yes npm run test:checkout`. Use a fresh disposable copy for another checkout run. The checkout tests consume fixture inventory.

## Fulfillment and sample invoices

Run `npm run db:setup` to upgrade an existing local database. Place a mixed-seller test order. The buyer receipt shows one simulated shipment per seller plus an expandable sample invoice with the seller, item quantities, shipping-inclusive line amounts and invoice total. Older orders receive invoice numbers during migration.

Staff sign in at `/work`. In a private terminal, run `npm run staff:code -- paper-team` and enter the printed one-time code. It expires in five minutes. The signed HttpOnly staff cookie expires in one hour. Anyone with local database and signing-key access is a trusted demo administrator. Keep codes and keys private.

| Demo identity | Queue access |
|---|---|
| paper-team | Paper & Pencil only |
| bind-team | Bindery House only |
| store-ops | Folio Supply only |
| platform-admin | All sellers |

Advance one delivery group through Reserved, Packed, Dispatched and Delivered. Reload the buyer receipt to see its latest state. Shipment changes are simulated internally. Invoice numbers identify sample documents, with no tax filing or external issuance.

For verification use the fresh disposable checkout procedure above. Run `npm test`, `DISPOSABLE_CHECKOUT_DB=yes npm run test:checkout`, then `DISPOSABLE_CHECKOUT_DB=yes npm run test:work` against the same production server. The last suite creates a separate mixed purchase, tests scope and updates its shipment. Run `npm run test:ledger` for an isolated settlement fixture; each run allocates a fresh synthetic sale.

## Notebook shelf and catalog review

The storefront now opens on the database-backed notebook shelf at `/`. Search by product name, copy or paper format. The original offer-comparison page remains at `/products/field-notes`. Visit `/work` with a code from `npm run staff:code -- catalog-editor` to draft a first-party notebook and offer; submit the draft. In a separate browser profile, sign in as `catalog-review`, approve and then publish. Publication atomically creates the product, notebook attributes, variant, offer and stock. Search the shelf, open the listing and place a demo order. Supported attributes are A5 or A6 and an even page count from 16 through 640.

## Order-linked simulated finance

Successful checkout now posts a balanced payment journal in the order transaction. Open an owned receipt, expand **Simulate a refund**, and refund one unit. The refund includes unit shipping; commission applies to the item price only, rounded down per unit in paise. The original invoice remains the purchase snapshot. The receipt separately shows refunded and net payment. A finance-only refund keeps inventory reserved.

From the local terminal, `npm run demo:payout -- <order-uuid> <seller-id>` records a synthetic payout of the current external payable. Repeat calls retain the same event. Later refunds record seller recovery. No payment provider, bank account or transfer instruction is connected.

After the prior disposable-DB suites, run `DISPOSABLE_CHECKOUT_DB=yes npm run test:finance` and `DISPOSABLE_CHECKOUT_DB=yes npm run test:catalog`. Finance changes demo offers to exercise the exact financial fixture, so run it after the original suites. Catalog runs its own production app process on loopback port 3031 (override with CATALOG_TEST_PORT), stops it and starts a fresh process against the same DB before the shopper purchases. Both write browser captures to SCREENSHOT_DIR when set.

## Runtime category templates and competing seller offers

Start the local app and database using the instructions above; run `npm run db:setup` on an existing checkout. Sign in at `/work` using the one-time staff code for each account, in separate browser profiles. The catalog workflow is at `/work/market`.

1. As `platform-admin`, create a parent category with required attributes, then a child category with its own requirements. Choose the child and create a shared product and variant. Required text attributes come from every ancestor.
2. As `paper-team` or `bind-team`, select that variant, enter a merchant SKU, unit price in integer paise and available units, save, then submit. Each account controls its own drafts. This slice uses new condition, included shipping and a simulated two-to-four-business-day ETA.
3. As `catalog-review`, approve and publish, or send the submission back with a reason. The seller can edit returned terms and resubmit. The customer can browse categories from the home page, search for the product and add a specific seller's offer to the cart.
4. Bulk import accepts a JSON array of up to 100 rows. Each object needs key (a stable row ID), variant (copy the ID from the seller workspace), sku, price and units. Each row commits independently. Fix a rejected row and resubmit; an already accepted row with the same key and payload is acknowledged. Reusing its key with different data yields a row error.

Run `DISPOSABLE_CHECKOUT_DB=yes npm run test:market` against the running production app and disposable database. Use TEST_URL, DATABASE_URL and SCREENSHOT_DIR as in the other suites. Each run creates fresh category names and variants.

The market desk shows the signed-in store. A first-party operator can manage its own offers and cannot administer category templates. For a partial bulk import, resubmit only rejected rows with repaired values and their original keys. If a response is interrupted, retry the same payload and keys: the server checks the committed row before creating another draft.

### Maintaining the published catalog

Open `/work/offers` as a store operator to edit the SKU, item price in paise and warehouse stock. Reload after a stale-edit warning and review the current values before saving again.

At `/work/templates`, a platform administrator can revise required text, whole-number and choice attributes. Each shared product keeps its reviewed version. A moderator can inspect the prior values and approve corrected attributes against the latest inherited requirements.

At `/work/duplicates`, a platform administrator records maker, model and pack count and proposes a canonical product. A moderator reviews the pair. Approval moves seller offers to the matching variants and permanently redirects the prior product URL. Products with incompatible packs, attributes or variant sets require separate listings.

Run `npm run test:live` and `npm run test:versions` with the same disposable database, TEST_URL and SCREENSHOT_DIR used for the market suite.

### Discovery

Use the search form at `/` for a product name, public product ID (the product URL segment), or recorded manufacturer model. Optional filters accept an exact variant colour and a maximum delivered price in rupees. Merchant SKU lookup is available to the signed-in store at `/work/offers`.

After `npm run db:setup`, run `DISPOSABLE_CHECKOUT_DB=yes npm run test:discovery` against the production app and disposable database with TEST_URL, DATABASE_URL, DEMO_PG_PORT and SCREENSHOT_DIR as above. Each run adds an isolated synthetic model, sleeve and seller offers. To verify the lookup-failure alert too, run a second loopback app on another port with DATABASE_URL pointing to an unused loopback port, and set FAILURE_TEST_URL to that app.

### Capacity and language examples

Run `npm run db:setup` in the loopback demo environment. On the storefront, search for `paani ki botal`, select Black and enter 1000 ml. Removing the colour constraint reveals the red 1000 ml offer at ₹900. The black 500 ml option costs ₹750. Product detail and the cart show the selected capacity. The sample catalog also contains a lamp and a backpack.

Run `npm run test:language` against a freshly seeded database and its running app before suites that publish additional catalog records. Use TEST_URL, DATABASE_URL, DEMO_PG_PORT and SCREENSHOT_DIR as described above. Keep checkout/finance fixtures on a second disposable database independent from seller price edits.

Set STOREFRONT_ORIGIN to the intended HTTP(S) origin for canonical links and sitemap URLs. The local default is http://localhost:3000. Run test:versions and then test:seo against the same disposable database and production app, with STOREFRONT_ORIGIN, TEST_URL and SCREENSHOT_DIR set. test:versions supplies a reviewed alias.

### Local discovery benchmark

Use a separate checkout directory and a fresh loopback folio_demo database on its own port. Start db:local, run db:setup, build and start the production app against that database. Set TEST_URL to its loopback URL and run `DISPOSABLE_BENCHMARK_DB=yes npm run benchmark`. The fixture adds 100,000 offers and runs ANALYZE. Repeating the command reuses the fixture. Avoid running normal regression suites on this database.

On the small seeded catalog run `npm run eval:heldout` for the separate English, Hindi and Hinglish evaluation report. It prints every miss for inspection. Its exit status indicates whether the evaluation ran; the reported score measures ranking quality.

### Simulated payment recovery

Start with a signed guest cart. At checkout, choose **Confirm on status check** and press **Place test order**. Reload the cart to resume the pending attempt. **Check again** resolves that attempt. A confirmed attempt opens its original receipt with separate seller deliveries. The declined outcome leaves the cart editable for a deliberate retry. Run `DISPOSABLE_CHECKOUT_DB=yes npm run test:recovery` on fresh disposable seed offers with TEST_URL, DATABASE_URL, DEMO_PG_PORT and SCREENSHOT_DIR set.

The blue retail storefront includes original generated illustrations of the demo merchandise. Its prices, available products and fulfillment terms come from PostgreSQL.

### Fixed-price demo quotations

From a populated cart, open **Review a fixed-price quotation**, then **Get quotation**. A revision fixes item prices in INR for 15 minutes for the displayed cart, seller, variant, quantities and Bengaluru delivery terms. Stock is checked at conversion. Requesting a new revision replaces the earlier one. **Accept quote and place test order** records a synthetic payment and opens the receipt. Reopen the quotation URL in the same signed guest session to see its history or recover the original receipt.

Use a disposable seed database and production app for `npm run test:quotations` with DISPOSABLE_CHECKOUT_DB=yes, TEST_URL, DATABASE_URL, DEMO_PG_PORT and SCREENSHOT_DIR.

### Demo invoices and discount allocation

A successful order issues one immutable INR invoice document per seller. Open **Sample invoice** on the receipt to see its number, issue date, items and total. Re-running issuance returns the original document. Migration 016 backfills older orders from their recorded purchase lines and seller names.

When requesting or reissuing a quotation, the optional **1% item discount** applies to items priced at least ₹1. Shipping is excluded. The server rounds the basket discount down to whole paise and distributes residual paise by largest fractional remainder, breaking ties by offer ID. An item's units can have two different net prices one paise apart. The receipt and refund simulator use those exact net prices.

Run `npm run test:quote-discount` against a fresh disposable seeded catalog and production app with the quotation test environment. Run `npm run test:invoice` after at least one checkout. These are synthetic commercial documents and discount rules.

### Buyer PDF downloads

Run the normal database setup to apply migration 018. Install Chromium locally and set
`CHROMIUM_PATH` to its executable if it is outside `/usr/bin/chromium` (on macOS
the Google Chrome executable is usually inside the app bundle). Run the server from
the repository root so it can load the bundled OFL Noto Sans Devanagari font.

Add a product to the cart, choose **Review a fixed-price quotation**, then **Get quotation**.
Each revision has a PDF link. After accepting, expand the sample invoice in each seller delivery.
The buyer's signed browser session authorizes every download, including cached copies.

With the disposable database and browser test environment from the checkout instructions,
run `node tests/sample-documents.mjs`. The test also requires Poppler's `pdftotext`.

### Sample credit notes and seller artwork

After a simulated refund, open the buyer receipt. The affected seller delivery has a
**Download sample credit note** link. Each note references its original sample invoice
and includes the settled per-unit refund, including freight. Migration 019 also creates
notes for previous settled order refunds at migration time. Previously issued invoices
keep the artwork available at their original issuance, including the text-only
wordmark for invoices issued before raster artwork support.

Run `npm run test:quote-discount` in the disposable browser-test environment described
above. This also checks a seller rebrand, original and replacement artwork, guest and
staff access boundaries, and repeated download. Install Poppler's `pdfimages` and
`pdftotext` for these checks. Demo logos are locally generated 64-pixel PNG book marks.

### Simulated settlement batches

After a mixed-seller checkout, open `/work/sign-in` with a development code from
`npm run staff:code -- settlement-desk`. Open the settlement page to prepare a batch.
Use a separate browser profile with account `settlement-review` to review and approve.
The desk can simulate failure and retry. A change to seller payables after approval
requires another review. Each batch covers the eligible sellers for one purchase.
A seller account such as `paper-team` can open **Seller statement** from its work queue.

An approver can schedule a new synthetic 5% commission revision with a future UTC time
and reason. External seller purchase records retain the applied revision. Historical
sales predating migration 020 retain their original recorded rates. First-party sales
use zero commission. All balances and disbursements are simulated INR.

For the settlement acceptance test use the disposable checkout test environment,
a fresh seeded database and running app, then run `node tests/settlements.mjs`.
The fixture changes demo offer prices and inventory. Run the earlier finance suite
on a separate disposable database.

### Multi-order settlement periods

Open **Settlement periods** from the finance desk. An operator selects an external
seller and a UTC delivery cutoff in the past. One open period claims that seller;
a conflicting single-order batch must finish first. Outstanding delivered receipts
accumulate through the cutoff, including previously unpaid deliveries. Existing
delivered orders without an original timestamp become eligible from migration 021.

An independent approver reviews the eligible payable, recovery, simulated payment
and carry. Recovery uses the same seller’s receipts purchased after the refund,
oldest recovery first. The balances are checked again before close. For a positive
net payment, enter the displayed synthetic reference in **Received payment reference**.
A zero net closes with an audit record and no payment reference. The seller can
review the period from their statement. Trusted development identities and sign-in
commands are documented above.

Run `node tests/periods.mjs` with the disposable checkout test variables, fresh
seeded PostgreSQL and a running app. This suite uses real checkout, persisted
refunds and synthetic shipment transitions. The callback simulation runs inside
the authenticated finance desk.

Operators can hold or release a specific external invoice with a reason. An active
receipt hold excludes that delivery from period settlement and blocks the legacy
payout command for the invoice. A released receipt can enter the next period.

### Local provider simulator

From **Finance → Payout eligibility and reconciliation** (`/work/finance/provider`),
sign in as `paper-team` and request review. In a separate profile use
`settlement-review` to approve, return or suspend the application. It asks for no
personal or banking information. Migration 022 starts external sellers unenrolled.
Existing orders, invoices and ledger entries remain readable. New positive simulated
disbursements require approval, including the development payout command. Zero-net
recovery closes can proceed without a transfer.

The finance desk shows a projected transfer after a committed single-order or period
payout. To submit an independent synthetic observation, create a local JSON file with
`event_id` (a fresh lowercase UUID), `seller_id`, `batch`, `reference`, `amount`
(a positive integer paise string), `currency` (e.g. INR), and `stage` (Submitted or
Confirmed). Copy the exact seller, batch, reference and amount for the transfer being
tested. From the project root run `node scripts/provider-report.mjs report.json` with
the demo database environment. This local simulator signs the report using the
ignored random key created by `npm run db:local`. The receiving function verifies
the signature before persisting the event. Refresh the finance view to compare
reported and projected amounts. Reports never initiate payouts.

Use `node tests/provider.mjs` on a fresh disposable schema with the browser test
environment. Run the stock-consuming period, settlement and purchase-finance tests
on separate fresh schemas. Their setup applies and approves the demo sellers through
the enrollment service.

### Package tracking and delivery support

Open **Track your packages** on a buyer receipt. **Packages and support** on the seller
work queue opens the same tracking history scoped to that store. This simulator uses
one package per seller delivery group. A buyer can request help for an affected
package; its seller can claim and review the case. Reviewing a case leaves the
physical package status intact.

For a local scan, use `node scripts/parcel-scan.mjs scan.json` with the loopback
demo database environment. Supply `event_id` (a unique UUID), `suborder_id`,
`kind` and `occurred_at` (ISO timestamp with timezone). Supported kinds are
Label created, Picked up, Delayed, Delivered, Feed unavailable and Feed restored.
The database records receipt time separately. Scans older than 48 hours are stale
for undelivered packages. Previously recorded fulfillment stages remain readable
when there is no historical scan timestamp.

Run `node tests/parcels.mjs` on a **fresh disposable database** with the checkout
browser test environment and app running. It creates a six-day-old synthetic
mixed-seller purchase via checkout, records historical scans, and exercises the
buyer and seller tracking pages. The test writes screenshot files to `SCREENSHOT_DIR`.

### Physical returns and item refunds

Open **Warehouse returns** from a seller's work queue. For a delivered purchase line,
select the purchased unit and its receiving warehouse. Units can arrive in any
order. Receipt keeps each unit outside sellable stock until inspection. Restock
adds one to that seller’s receiving warehouse. Quarantine adds none.

The seller can initiate an independent simulated refund for each received unit. The invoice line
and unit ordinal identify the entitlement, including its original price and freight. A separate
`returns-support` account can take over that same pending case in `/work/returns`.
Only the current handler can settle it. Use `npm run staff:code -- returns-support`
for a local sign-in code. Buyers open **Returns and refunds** from their receipt to
review inspection and money separately. The original invoice stays available.

Run `node tests/returns.mjs` with the disposable checkout browser-test environment
on a fresh database schema. It uses checkout, two independent sellers and the
first-party store; it creates a synthetic receiving warehouse and updates fixture stock.

### Operations review

Open `/work/operations` after signing in with a local development staff code. The platform administrator can pause or restore a seller’s new sales and record the reason. The finance operator claims a reconciliation exception and submits findings. A separate finance approver closes the review. Use **Compare projected and reported transfers** for the signed simulator observations. Payout eligibility has its own review under `/work/finance/provider`.

Run `node tests/operations.mjs` using the disposable PostgreSQL and browser environment described above. Give it a fresh schema and start the app against the same schema.

### Split a seller delivery

In the seller’s **Packages and support** queue, open **Split package** on an unscanned, reserved multi-unit package. Select an item and enter the quantity to move. At least one unit must remain in the original package. Subsequent scans target the individual package UUID. The simulator’s existing JSON field `suborder_id` accepts this UUID; the first package retains the original delivery group UUID for historical integrations. Buyer tracking is linked from the original order receipt. A seller delivery is complete when all its packages have delivery evidence.

Run `node tests/split-packages.mjs` against an isolated fresh schema and a production app using that same schema. Set the disposable checkout, test URL and screenshot variables as for the parcel regression.

### Replace a defective unit

From the order receipt, open **Returns and refunds** and request a like-for-like replacement for a delivered unit. The seller uses **Warehouse returns** to record simulated reverse pickup, receive and quarantine the original, reserve the same offer from sellable stock, and dispatch the replacement. The buyer confirms receipt on the original returns page. A sibling package may still be in transit. If the original seller lacks a spare, the case waits for stock. Each step is a local simulation.

Run `node tests/replacements.mjs` with the disposable checkout browser environment and a fresh schema. The test replenishes one synthetic seller spare after verifying the out-of-stock state.

### Cancel before dispatch

Open the order receipt and follow **Returns and refunds**. Each eligible unit shows its original paid amount and a cancellation button. The local simulator accepts an unshipped unit in preparation or with a label, while an unavailable feed or ambiguous delay requires review. After cancellation, download its sample credit note from the unit or the receipt. The warehouse queue and dispatch scans count only the units still to ship.

Run `node tests/cancellations.mjs` with a fresh disposable checkout schema, the production app on that schema, and the standard browser-test environment variables.

### Simulate a missed reverse pickup

On a delivered unit, open **Returns and refunds**, choose the next demo day’s morning or afternoon window in IST and select **Book pickup**. The optional fictional inspection note is private to this return. In **Warehouse returns**, the owning seller can simulate a missed attempt. The buyer can then book another window. Confirming collection unlocks the seller’s existing warehouse intake and inspection actions. Recording a missed or collected attempt advances the simulated event time to the window boundary; no courier is contacted.

Run `node tests/reverse-pickup.mjs` on a fresh disposable schema. Set `DISPOSABLE_CHECKOUT_DB=yes` and `DEMO_PICKUP_CLOCK=2027-01-10T03:00:00Z` **on the test app server** as well as the test process. Use the usual `TEST_URL`, `DATABASE_URL` and screenshot settings. The fictional evidence selector accepts a predefined plain-text sample; arbitrary user documents are outside this demo.

### Quote a different variant

After the original seller receives and quarantines a defective unit, open **Returns and refunds** on the buyer’s receipt. Under **Alternative variant**, select a different variant and review its price. The quote shows the original net item price and one fixed INR difference. Accept, decline, or simulate a failed collection on a higher-priced alternative. A pending quote pauses like-for-like reservation while the buyer decides. The seller dispatches an accepted exchange through the replacement queue; the buyer confirms receipt.

This local policy permits only the same seller, shared product and condition. It retains original freight, adds no exchange freight or tax, and requires an unsettled sale. Production exchange terms and documentation need separate review. Use `node tests/variant-exchange.mjs` against a fresh disposable schema and the production app pointed at that schema.

### Order support conversations

Open **Get help with this order** from the receipt. Choose the seller’s package or an individual unit and use fictional details to describe the issue. Existing conversations show their current owner, latest update, next action and timestamped history. Sellers open **Seller support** from their work queue. A seller can claim a case, reply, resolve it, or hand it to platform support with a reason.

From the local returns-support account open **Support conversations**. **Route cases older than 24 hours** applies the simulator’s aging rule. Platform reviewers can claim escalated cases and review the linked unit’s existing evidence. Delivery and item support do not initiate payments or refunds. Run `node tests/support.mjs` against a fresh disposable schema and production app with the same browser test settings as the fulfillment suite.
