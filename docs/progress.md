# Feature tracker

| Milestone | Status and next proof |
|---|---|
| 1 Working marketplace | Product, variant, seller, offer and warehouse stock slice verified. Next, place a mixed-seller demo transaction, reserve stock atomically under contention, split parent and seller suborders, and verify role work queues, invoices and shipments. Replay commission and refund events and assert each ledger effect occurs once. |
| 2 Catalog and design | Expand attributes, category templates and reusable components. |
| 3 Discovery and SEO | Add discovery, indexable category routes and structured data. |
| 4 Transactions, invoices and quotes | Extend milestone 1 proof to complete document and quote flows. |
| 5 Marketplace finance | Reconcile commissions, settlements and refunds. |
| 6 Operations | Verify warehouse and service workflows with role permissions. |
| 7 Growth and analytics | Define event contracts and consent-aware reporting. |
| 8 Launch readiness | Review security, accessibility, backups, load and recovery. |

## Verified on the product route

Clean README-only base on local work matched origin/main at 60bb9c4bc461572705fd854d3c40b393dc59ddea. No repository instruction files. Implemented on codex/marketplace-foundation. Run commands are in README.

PostgreSQL setup ran twice without duplicating seed rows. Tests exercised negative stock, invalid price, warehouse ownership and single first-party-store constraints. Production Chromium entered through the root redirect at 360, 390 and 1440 px. Native radio arrow selection, mobile row taps, both colours, the long merchant name, the sold-out offer, available delivery windows and horizontal overflow passed. Lint, strict TypeScript and production build passed.

Paper & Pencil changed from ₹838.50 delivered and four units to ₹807.25 delivered and seven units after a reload. Peer rows matched in the browser and all four other offers and their stock rows matched in PostgreSQL. The test restored the full original snapshot.

The system had no PostgreSQL binary, so the development helper runs a real user-owned server from the locked package. A first setup hit a SCRAM password error. Supplying the generated local credential in the connection URL fixed it. Screenshot inspection found a wrapping notebook imprint and a dark transient touch highlight. Fixed both and reran the production browser checks.

Physical phones, screen-reader announcements, other browser engines and translated catalogs still need testing. The demo covers one destination and seeded fulfillment terms. Future checkout, finance and operations proofs remain pending.

## Milestone 1 checkout update

Implemented signed guest carts, seller-grouped review, persisted purchase and seller suborders, inventory allocation and a session-private receipt. Product comparison remains available from the cart. Numeric totals and shipping are derived from PostgreSQL. Checkout captures include 390 px and 1440 px review and confirmation.

Next sub-slice: seller-scoped work queues, invoices and shipments, then a replay-safe finance fixture. Start from ₹4,000 paid, ₹150 commission and ₹2,850 payable to the external seller. After a ₹500 partial refund, assert ₹3,500 net, ₹125 commission and ₹2,375 external payable. Repeat the same event and check every balance and entry count.

Fresh npm ci, PostgreSQL bootstrap and migrations, lint, production build, strict typecheck and the product regression suite passed. Two concurrent buyers competed for one unit: one order committed. Replaying the winner returned the same order. A stale quote was rejected, and a simulated decline restored inventory and produced zero receipt lines. Chromium added a store offer and a third-party offer, reloaded the cart, declined once and completed a ₹1,687.50 test purchase with two suborders. Another browser session received HTTP 404 for its receipt. The first browser assertion matched both the heading and Next.js route announcer. The corrected test targets the heading role and passed on a fresh database.

## Milestone 1 fulfillment and ledger checkpoint

Completed signed staff sessions for two independent seller teams, first-party operations and platform administration. A mixed purchase produced two independent delivery groups. Only the assigned group appeared in each merchant queue; the unrelated merchant saw neither, and the administrator saw both. Identity tampering, reused sign-in codes, cross-seller mutations and invalid/stale shipment transitions were rejected. Re-submitting checkout preserved both invoice numbers. The buyer saw one dispatched group alongside one reserved group and opened a seller-specific sample invoice.

The initial rendered confirmation still described all items as reserved after one shipment advanced. Replaced that static sentence with delivery-group guidance. Also moved the queue action beside its status after desktop inspection showed them at opposite ends of the card.

An isolated, append-only PostgreSQL fixture passed the ₹4,000 payment and ₹500 partial-refund proof. At 500 bp on external items, commission moved from ₹150 to ₹125 and combined payable from ₹2,850 to ₹2,375. Final seller amounts were ₹475 and ₹1,900. Own revenue stayed ₹1,000. Concurrent replay produced one compensation row; conflicting, stale and excessive refunds were rejected. Every journal row balances in integer paise.

Verification commands: npm ci, npm run db:setup, npm run lint, npm run build, npm run typecheck, npm test, npm run test:checkout, npm run test:work and npm run test:ledger. Browser coverage uses Chromium at phone and desktop dimensions. Remaining work: after-payout recovery, production identity and session revocation policy, carrier integration, statutory invoice requirements, physical-device and assistive-technology testing, and connecting the synthetic finance model to actual checkout events.

## Milestone 1 integrated checkout finance and first catalog workflow

Verified baseline ccb22dc82df3de97bd32969959d5bb9f2c903764 on a clean feature branch. Checkout now writes the payment journal inside the inventory/order transaction. Receipts support owner-scoped one-unit refunds. Older purchases receive an opening event on migration. The original fixture suite continues to exercise isolated sales.

A Chromium buyer selected the three sellers and purchased four units for ₹4,000. A receipt action refunded one ₹500 unit; PostgreSQL showed ₹3,500 net, ₹125 commission, ₹475 seller A payable and ₹1,900 seller B payable. Repeated submissions added no event. Following a simulated ₹475 payout to A, refunding its remaining unit left zero A payable and ₹475 recoverable. Foreign-owner and invalid-quantity commands failed. There is no collection of the recovery balance or stock return in this checkpoint.

An employee drafted a first-party A6, 96-page notebook with a ₹349 offer and five units. The DB rejected an odd page count; the employee could not approve, the moderator could not draft, and an approval skip failed. The listing was absent from storefront search until published. Replaying publication created one offer. The browser found the listing after restarting the app, bought it, and verified four units remained. Tests also refresh the purchase receipt across a process restart.

The first browser test exposed an ambiguous accessible name on the format selector. Added explicit names for category and format. Mobile receipt inspection showed refund totals below all seller cards; moved the summary above those cards on phones. The original single-result shelf stretched across the desktop; constrained card width, added notebook illustrations and provided a cart link.

Coverage: migrations, lint, strict typecheck, production build, original product/checkout/fulfillment/ledger tests, test:finance and test:catalog. Finance and catalog screenshots use Chromium at 390 and 1440 px. Scope remains one notebook category and first-party listing authoring. Draft revision/rejection, multi-category schemas, real returns, settlement reconciliation, physical-device testing and production controls remain open.

Final regression testing caught a navigation timing issue in the storefront test: the notebook title is also a shelf heading, so the assertion could run before client navigation completed. The suite now waits for the product URL before checking it. Repeated upgrade testing on three pre-existing purchases reconciled every stored total with its opening payment journal.

## Milestone 2 category and competing-offer checkpoint

Clean starting revision 977b70aedbaca0c76078f9c3e0a34d7ebf13d4a0. Implemented runtime parent/child category templates, required inherited text attributes, shared products and variants, tenant-scoped offer authoring, revision-aware moderator review, reasoned returns and append-only audit. Two external sellers used the same SKU on one variant with independent terms and stock. The browser compared ₹1,399.50 / seven units with ₹1,299.00 / three units and selected the cheaper seller for the cart. First-party operators cannot create category templates.

Added JSON bulk submission with per-row validation, repair, idempotency and conflicting-key detection. Initial inspection showed a stale empty list after successful import and duplicated list numbering. Revalidated the desk after import and removed redundant numbering. Moved offer comparison above specifications on phones and kept accessible button names aligned with the visible Add to cart label.

New test: test:market, using PostgreSQL and Chromium at 390 and 1440 px. It exercises the new category, inherited validation, tenant boundaries, approval/send-back/revision flow, audited history, same SKU for two sellers, individual import errors and repair, published seller comparison and cart selection. Existing product, checkout, work, ledger, finance and catalog tests remain in the regression suite.

Still open: editing published terms, typed or enumerated attributes, template evolution, product deduplication and canonical redirects, richer media and category merchandising, and physical-device and screen-reader verification. Milestone 2 remains in progress.

### Recovery and import repair verification

Source recovery: local clean branch and complete-history bundle both pointed to 4dedb292a74d2aaf5a7f6daca092130281135b72, directly after the Milestone 1 checkpoint. Staged, unstaged and untracked inventories were empty. The previous clone and three browser captures survived.

Original synthetic data recovery: the server was stopped. A copy of its PostgreSQL data directory was opened with default read-only transactions; no original database setup or reseed ran. The copy contained migrations through 007_market, two accepted Bindery import keys, one Bindery draft, one published Bindery offer and one published Paper offer. Audit counts included two categories, one shared product, four draft saves, three submissions, one return and two publications.

Replay: a separate fresh database and the earlier production app reproduced two persisted drafts while the repair was absent from the visible seller list before refresh. The fixed desk revalidates after every accepted batch or acknowledged replay. Results are announced in a polite atomic status region. The keyboard submit button retains focus during submission. The current store and business role are shown on the desk. A dropped response preserves the entered row and its key for retry.

The resumed Chromium run used a long Hindi/English shared product title. Keyboard submission committed one row and reported the invalid price on the other. Only the corrected row was retried. Dropping its HTTP response after server processing preserved the input; retry acknowledged the committed key, and the live list showed both drafts exactly once before and after reload. Focus stayed on the submit button and the status region contained the outcome. Separate first-party and independent seller sessions showed their own store and could not see one another's draft. Captures cover the partial error at 390 px and the repair plus competing offers at 390 and 1440 px. Screen-reader speech and physical handsets remain unverified.

## Published offer maintenance

A store-scoped seller or first-party operator can edit a live SKU, item price and one warehouse's available stock at /work/offers. Offer and inventory row versions are compared under lock with the versions rendered in the form. A checkout reservation or concurrent terms change invalidates a stale form. Updates, matching published submission changes and before/after audit are atomic. Tests use a disposable database and verify unchanged peer rows.

## Versioned templates and reviewed canonical products

Migrations 008 and 009 pin existing shared product definitions to the initial effective category schema. Later revisions preserve those versions. Admin edits propagate inherited requirements to descendants. Moderators must supply valid corrected values to approve a product for the current version. Text, whole-number and choice rules are supported.

Canonical review requires a recorded maker, model, pack count, matching category, reviewed attributes and matching variant labels. Admin proposes and moderator decides. Approval moves the draft and live offer references in a transaction, records the decision and serves a permanent redirect from the prior product URL. Offer IDs, sellers, prices, SKUs and warehouse stock survive. Chains and incompatible variants or multipacks are rejected. This is a manual process for shared catalog records. Automated duplicate discovery, legacy seeded product consolidation and richer catalog media/merchandising remain deferred.

PostgreSQL and Chromium verified grandfathering, typed inherited requirements, stale moderator corrections, role checks, incompatible pairs, decision replay, unchanged competing offers and an HTTP 308 followed by the browser. The 390 px moderator capture shows a focused numeric field and choice control, and the 1440 px destination shows both delivered prices. Desktop Chromium emulation was used for the phone viewport. Physical devices and screen-reader speech remain untested. A lint failure on an unescaped apostrophe in the identity form was fixed before the production build. The next catalog test should cover an existing open cart and historical receipt across a canonical decision.

## Consolidation continuity

Two independent Chromium buyer sessions added the original offer before moderator approval. One purchased immediately. After approval the open cart displayed the canonical title with the same offer and seller, then purchased one unit from the same warehouse. Its peer stock stayed unchanged. Reloading the issued receipt preserved the original title, seller, invoice number and amounts. The old public URL returned HTTP 308. Reproduce with test:versions.

## Milestone 3 · first ranked search

PostgreSQL simple full-text search and literal multilingual matching cover the published catalog. Public product ID and manufacturer model receive explicit ranking priority. Migration 010 adds a GIN text index and exact lookup indexes. A separate signed-store query handles private merchant SKUs. Public eligibility compares exact colour, delivered paise and positive stock on the same offer before selecting a displayed minimum.

Judgments in test:discovery cover a model against its accessory, the public ID against its mention in the accessory description, Hindi and Hinglish catalog text, an unrelated private SKU, and an offer-level price/stock trap. The black headphones cost ₹1,020 delivered. A ₹600 red variant and a cheaper sold-out black offer must both fail a black ₹1,000 query. Chromium verifies the distinct empty and ineligible statuses; a separate app pointed to an unavailable loopback database verifies the lookup-failure alert. Mobile captures use a 390 px emulated viewport; desktop uses 1440 px.

Remaining discovery work includes multilingual synonym/transliteration evaluation beyond literal catalog terms, additional typed category facets, pagination and query-plan/latency measurements at representative scale. Rendered canonical metadata, sitemap, indexing controls and structured-data checks remain open. The next judged query should exercise differing capacity and colour on sibling variants, followed by a measured search plan over a larger corpus.

## Discovery · sibling capacities and language matching

Capacity is an optional integer in ml on the variant. Colour and capacity identify the variant within a product and both constrain the same offer in search. Capacity participates in duplicate review and in the cart/receipt variant description. Existing variants retain unknown capacity and cannot satisfy a capacity filter. The applied constraints have keyboard-operable removal links; each preserves the query and other constraints.

A bounded vocabulary expands whole queries for five catalog terms. Exact public identifiers and models retain priority, followed by original text and expanded results. Hindi and Romanized phrases use a hand-authored mapping marked pending language review when it contributes an expanded match. Typo recovery accepts a unique dictionary term within one insertion, deletion or substitution for alphabetic inputs of 5–16 characters. Numbers, identifier punctuation and private SKUs are excluded from spelling recovery. This does not implement general-purpose transliteration.

On the fresh synthetic drinkware, lighting, bags and stationery catalog, test:language passed 103 query/filter judgments from 51 distinct query strings. Judgments check the first result or expected no-result reason. Five wordings of the bottle query exercise positive and negative price/colour/capacity combinations. Existing discovery tests separately cover accessory ordering, tenant privacy, stock eligibility and lookup failure. Chromium at 390 px verified the crossed selection and keyboard removal. At 1440 px the remaining 1000 ml constraint returned ₹900 and displayed the pending-review language label.

The corpus is authored from demo vocabulary; independent bilingual judgments and held-out queries remain open. There is no postcode-level fulfillment evidence in this catalog. Postcode-specific availability and delivery prices are unknown. Rendered canonical metadata, crawl policy and representative-scale search latency remain open.

## Discovery · rendered SEO

Product and category IDs are stable canonical paths. Search, filter and private routes carry noindex directives. Sitemap URLs and JSON-LD use the configured storefront origin. Tracking parameters and variant selectors canonicalize to the product. Variant selection survives reload. A reviewed old product redirects permanently; an unpublished/withdrawn product with no offers returns 404 and leaves the sitemap. Sold-out live offers retain their visible price and OutOfStock state.

With JavaScript disabled, Chromium rendered the clay edition at 390 px and the moss edition at 1440 px. Structured offers matched each visible delivered INR price, seller and stock state. CSS uppercases the capacity label; the test was corrected to compare its text case-insensitively. Initial strict typing also identified an untyped offer projection, fixed before the production build. Indexing by external search engines remains unverified.

## Discovery · workload and held-out evaluation

A dedicated loopback fixture adds 10,000 products, 20,000 variants and 100,000 offers across five synthetic stores (100,009 offers including the seed). Migration 012 indexes offer-to-variant lookup. Six repeated query shapes cover public ID, model, family text with colour and price constraints, no match and a broad filtered term. Hardware: Intel Xeon Platinum 8573C; container quota 4 CPUs, 16 GiB memory; PostgreSQL 19.0, shared_buffers 128 MB. After six warm-up requests per mode, four concurrent callers completed 48 measured requests per mode. OS and database caches were not flushed. Query-service p50/p95/max were 145/261/273 ms. Production loopback HTTP through full response body was 172/382/580 ms. No CDN, distant network, browser painting or real shopper distribution is represented. The numerical acceptance threshold was unavailable for this run.

The held-out file added 52 distinct synthetic query strings after the matching logic was fixed. Correct top result: 32/52 (61.5%). The original 103 authored query/filter judgments use 51 distinct strings, taking the combined distinct count to 103. Misses include “water flask”, “task light”, “travel backpack” and “likhne ki copy”. The held-out set is reported separately and was not used to tune the matcher. Next: collect independent fluent judgments, add a new unseen evaluation set before tuning, and repeat the benchmark with sustained mixed traffic and cold/warm separation. Postcode truth and external indexing remain unverified.

## Discovery quality checkpoint

Recovery began at clean c28d8cac with empty staged, unstaged and untracked inventories. The previous database directories survived with stale process files and no listeners. A copy of the scale database reported 100,009 offers and 14 migration markers before the new migration. The owner-facing baseline uses its own restored checkout and isolated demo database.

All 20 previous diagnostic misses returned empty. None returned an eligible lower-ranked item. Eighteen suggest lexical retrieval or language coverage gaps. Two judgments need evidence: “thermos bottle” can imply a specific brand and “small daypack” specifies a size absent from the listing. These remain unresolved, with no human relabeling. No failures were traced to stock or seller scope.

Commit c3b2174 froze 28 new cases before tuning. New development examples exercise modifiers, accessory terms and protected identifiers. Phrase expansion now preserves every unmatched word as a search requirement. Signed merchant lookups and exact identifier precedence remain unchanged. Multiple acceptable IDs were pre-judged for broad queries. Baseline to candidate correct top-1 and top-5 counts were identical at each cutoff: exact identity 3→3 of 3, composed phrases 1→9 of 10, broad intent 3→3 of 5, expected-empty/privacy 6→6 of 6, and variant eligibility 4→4 of 4. Total 17→25 of 28. Empty states count only where explicitly expected. The tiny assortment rarely yields five candidates. This set was frozen by the implementer; it is not independent human evaluation.

On a copied 100k synthetic workload, plans showed ~94 ms for one exact public ID, with joins evaluating product text across 10,004 products. Migration 013 stores the generated text vector and rebuilds the GIN index. Tests verified insert, edit, removal and index rebuild. Prior baseline p95 was 261 ms service / 382 ms HTTP. In this session before materialization, the same workload measured 391 / 305 ms; after materialization 193 / 197 ms (p50 74 / 95 ms). Service met the 300 ms target on the final warm run. Four concurrent callers, 48 requests per mode, six warm-ups, 4-CPU quota, 16 GiB and 128 MB PostgreSQL shared buffers. Complete HTTP includes request handling, SSR and body transfer. The two samples are separate; subtracting percentiles does not isolate framework cost. First HTTP after app start took 391 ms before and 432 ms after the change; the pre-change fresh service pool took 112 ms. Filesystem caches remained warm. No sustained or nationwide latency claim.

Real Chromium at 390/1440 px verified composed results and the pending-language-review label. The product, alias, variant, sitemap, noindex and structured-data regressions passed. Independent fluent judgments, postcode evidence, longer mixed workloads, broader ambiguity and production monitoring remain open.

## Milestone 4 · checkout recovery and retail storefront

Migration 014 records a demo attempt, accepted integer-paise total, basket, quote and simulated outcome. The signed guest owns the basket. Acceptance locks the basket, rechecks server prices, shipping, ETA and available units, and permits one pending attempt. Settlement locks the attempt, rechecks the quote and commits order, capture journal, reservation movements and confirmed state together. A declined attempt rolls back the attempted purchase and records the decline while preserving the cart. Replay uses the recorded result. Browsing or checking the cart via GET never captures a payment.

A 390 px Chromium test explicitly confirmed a mixed-seller simulation, saw pending status with keyboard focus on Check again, and verified unchanged stock. The test forwarded the status POST, let the server finish, then dropped its response. Reopening checkout recovered the original receipt, both seller groups, one capture and one unit reserved from each offer. Another guest was denied. Replaying settlement left stock unchanged. A declined cart rejected a stale delivery window before an intentional new confirmation. Real provider timeouts, webhook delivery, physical phones and screen-reader speech are unverified.

The customer UI now has a search-first header, category navigation, photographic product cards, featured notebook, delivered-price hierarchy and touch-sized checkout controls. Asset images are generated demo representations. Initial desktop crops cut off portions of products; card aspect ratios and mobile notebook image fitting were adjusted after screenshot review.

Remaining Milestone 4: versioned buyer quotes with expiry and acceptance, invoice particulars and immutable document revisions, and deterministic integer-paise discount allocation across sellers/units. Next test: a one-paise residual across mixed-seller lines, followed by a partial refund reconciling to the accepted quote. Existing sample invoices and finance fixtures do not establish these new flows.

Validation used application ports 3060/3062/3063 and isolated local databases. The separate visual review app on port 3064 uses a clean demo database. Lint, typecheck, production build, payment recovery, mixed checkout, work queues, ledger, finance, catalog, moderation, language matching, SEO and consolidation were exercised. The old storefront navigation test briefly matched two notebook headings on the new homepage while navigation was in progress. It now waits for the product page's level-one heading. The existing owner preview on port 3000 continues serving its previous build.

## Milestone 4 · fixed-price quotations

Migration 015 stores immutable numbered cart snapshots with item/variant/offer/seller identity, condition, quantities, shipping charge, ETA and currency. Each revision expires after 15 minutes, using the PostgreSQL clock. The guest accepts the latest revision via an explicit simulated-order action. The basket lock serializes competing submits, reissue and regular checkout. Conversion checks current identities, quantities, delivery and stock; it uses the saved item price even if the seller has since updated it. The same transaction writes purchase lines, reservations, capture journal and the one-to-one conversion. A second expiry check after stock locking rolls everything back if the deadline passed while waiting.

PostgreSQL and Chromium on a separate app and database verified scoped access, stale-tab recovery, visible revision history, expiry and reissue, delivery/stock rejection, preserved agreed price and one capture/decrement under competing submits. The browser test originally used a single-page Playwright context for the stale-tab scenario; switching to an explicit shared browser context exercised both tabs in the same signed session. The demo assumes Bengaluru delivery and does not verify postcode serviceability. No real payment or device was used.

### Invoice and rounding checkpoints

Migration 016 issues immutable per-seller invoice documents during the order transaction and backfills existing purchases. The buyer receipt renders the saved invoice issuer, number, issue date, currency, lines and total. PostgreSQL tests repeated issuance concurrently, attempted a document rewrite, and changed the seller-order label inside a rolled-back test transaction. The issued document remained stable.

Migration 017 adds an optional synthetic 1% quotation discount on items priced at least ₹1. Shipping is excluded. The server floors the basket discount to paise, allocates remainder paise to units in descending fractional order with an offer-ID tie-break, and records discounted units at their actual net prices. A mixed-store order applied ₹24.48, captured ₹2,501.52 and preserved two original invoice documents. Refunding a unit discounted by ₹8.00 returned ₹830.50 including shipping. Repeating that refund kept the balance unchanged. The same purchase path posts inventory reservations and the balanced payment journal. These rules do not model tax invoices, legal corrections, real funding or provider settlement.

### Transactions · buyer PDF downloads

Recovered clean aae466c on the development branch. Previous regression database contained eight invoice snapshots and zero quotations. Separate test server and PostgreSQL instance used ports 3068 and 55470.

Quotation revisions and seller invoices are downloadable from their buyer pages. Each lookup checks the signed basket owner. The renderer uses the issued snapshot and its text wordmark. Migration 018 retains the original generated bytes across concurrent inserts, retries and subsequent releases. Bundled Noto Sans Devanagari and local Chromium handle shaping and tagged PDF output. Every file carries a sample label.

Verified production build, lint, typecheck, quotation, invoice, discount/refund, payment recovery and checkout tests. At 390 and 1440 CSS pixels Chromium exercised keyboard PDF downloads, historical revision retrieval, foreign-session denial, purchase and receipt. A seller-order rename before the first PDF render preserved the issued seller identity. Repeat invoice and revision downloads compared byte-for-byte. A separate persisted synthetic quotation supplied 36 distinct bilingual item codes at two units of ₹175.50. All codes extracted once, in order. Its three A4 pages repeated headers and ₹12,700 totals. Merchandise ₹12,636 plus freight ₹100 less discount ₹36; tax ₹0. Render inspection showed intact rows; the final page had one item and the breakdown.

The 36-row layout fixture uses seeded snapshot data. The purchase test uses a storefront product. Separate uploaded logo assets, credit-note downloads, certified PDF accessibility, physical phone and independent Hindi review remain open. Next test: refund one unit, retrieve the original seller's sample credit note and confirm replay preserves its number, value and bytes.

### Transactions · settled refund documents and issuer artwork

From clean 7c2b97a, tested on app 3069 / PostgreSQL 55471. Migration 019 records one immutable note per settled refund event in the journal transaction. Its amount is the cash reversal; its item, issuer, number reference and artwork come from the affected seller's original invoice. Historical settled purchase refunds receive a note dated at migration. New invoices snapshot original locally generated PNG bytes during issuance. Invoices issued before artwork support keep their wordmarks.

The mixed-seller discounted purchase paid ₹2,501.52. Refunding the external unit credited ₹830.50 (₹799.50 + ₹39 freight − ₹8 discount), leaving ₹1,671.02. Replaying the refund produced one CN and repeating the download returned the original bytes. A different signed buyer and a different seller's staff session received 404. Only the affected delivery displayed the link. Retired the green artwork and renamed the seller before the first PDF render; both the original invoice and credit note contained the original issuer and identical extracted logo pixels. A later purchase reflected the blue replacement and new name. Browser checks used 390 and 1440 CSS pixels, keyboard activation, viewport overflow assertions and visual inspection. No upload interface or remote asset dependency was introduced.

Production build, lint, typecheck, discount/refund, payment recovery, quotation history, invoice retry and checkout regressions ran on the isolated instance. Next document checks for any production scope include screen-reader and independent language review, document-retention policy and jurisdiction-specific requirements. These documents remain synthetic.

The first chained checkout run exhausted the four-unit external offer after earlier purchase tests and correctly disabled Add to cart. Restored the four seeded saleable stock counts in the disposable DB and reran checkout successfully. Run stock-consuming suites with fresh fixture inventory. The historical quotation and three-page, 36-line bilingual document regression also passed.

### Milestone 5 · single-order settlement batch

Started on clean fe56b4c. Each batch covers external sellers for one purchase. The finance operator prepares and executes it; an independent finance approver signs off on the seller amounts. A held or failed batch posts no disbursement. Approval captures integer paise per seller in immutable audit history. The worker locks the same sale row as refunds, checks the approved amounts, and posts the whole batch and audit transition in one transaction. A stale action version does nothing. The seller statement filters ledger rows by the signed account; finance staff see the batch audit. Pre-migration purchases retain the historical rate. New purchases retain a specific effective-dated 5% policy revision for each external seller. The approver can schedule a successor with a reason. First-party commission is zero.

Real PostgreSQL 55472 and production Chromium 3070 exercised the ₹4,000 order: first-party ₹1,000, seller A ₹1,000, B ₹2,000. Initial commission ₹150, payable ₹2,850. A ₹500 refund after approval forced the batch back on hold; net payment ₹3,500, commission ₹125 and payable ₹2,375. After reapproval a simulated failure posted zero. Concurrent retries settled A ₹475 and B ₹1,900 exactly once. A second ₹500 refund after payout recorded ₹475 recovery for A; B was unchanged. Journal residual was zero. A later purchase used the new effective policy; the earlier purchase retained the original. The test exercised role denial, a tenant-filtered seller view, visible audit history and keyboard retry. Inspected Chromium screenshots at 390 and 1440 CSS pixels. Lint, types and production build passed. Independent database 55473 passed the existing ledger and browser purchase-finance regressions.

Remaining scope includes multi-order settlement periods, collection/netting of recovery against later sales, zero-balance batch closure, onboarding and provider simulation. This batch is an internal demo disbursement. The local development fixture payout command remains available to trusted developers. Next test: one seller accumulates two sales in a period, carries recovery forward, and settles only the net approved amount.

### Milestone 5 · settlement periods and recovery

Migration 021 adds per-seller periods, delivery timestamps, append-only receipt holds, period revision history, simulator callback receipts and an inter-order clearing column. Each clearing posting balances within its own order; offsets across the seller's orders balance together. Currency remains integer INR paise. A period selects unpaid external deliveries through an explicit UTC cutoff, excludes active invoice holds and carries unpaid recovery forward. A receipt can cover a refund posted before that receipt's purchase. Source refunds and receipts are allocated in chronological order. Legacy delivery and refund timestamps use migration time when original timestamps are unavailable.

Preparation, review and close lock the seller and that seller’s sales in order. Existing purchase refunds serialize on the same sale locks. One open period per seller blocks overlapping period claims and legacy payouts. Open single-order batches block period preparation. A later cutoff collects earlier eligible balances still outstanding. The approving actor must differ from the preparer. The close transaction compares its current eligible balances and recovery allocation to the approved snapshot and returns changed amounts to review. A zero close records an audited revision with no provider reference. Positive closes validate a simulator-generated reference and journal the postings atomically. Missing, wrong, matched and duplicate callback outcomes are recorded. The simulator accepts finance-staff actions only.

Verified the final production build on 3074 with PostgreSQL on 55476. Two eligible ₹190 receipts absorbed ₹380 of ₹950 recovery. The zero close carried ₹570; a later ₹1,140 period paid ₹570 once. A held delivery and a delivery after cutoff stayed out of the first period. A released receipt was eligible later. B’s ₹190 statement remained separate. A refund after B’s approval invalidated its reference and required fresh approval for zero close. An earlier unpaid B receipt did not offset a later B refund. Missing, wrong, matched and concurrent duplicate callback outcomes were traceable. Journal residual and seller clearing sum were zero. Captured and inspected a 390 px seller statement and 1440 px operator error state in Chromium. Empty state, invalid cutoff selection with no qualifying receipts, authorization denial and keyboard zero-close were exercised. A first browser test used an overly exact selector for the seller dropdown; corrected the test to locate the combobox and reran with fresh stock and ledger. Lint, types, webpack production build, original settlement fixture, ledger regression and ₹4,000 purchase-finance regression passed using isolated fixtures.

Open: provider onboarding, external signed callback transport, provider statements and bank reconciliation, large-volume period performance and independent assistive-technology review. The local callback reference verifies the approved simulated period; it is not a provider credential.

### Milestone 5 · simulated provider enrollment and reconciliation

Started at clean de5618a. Migration 022 starts sellers unenrolled and records versioned applications and decisions. A seller can apply only for their own store. A finance approver can return, approve or suspend an application. Stale decisions have no effect. No identity or banking documents are collected. Positive disbursements in the common PostgreSQL journal acquire a shared lock on an eligible enrollment; a concurrent suspension serializes against that posting. Ineligible legacy payouts and period closes roll back atomically. History, order visibility, refunds and zero-transfer settlements retain their earlier rules.

The expected transfer comes from committed journal entries. Each period reference or order reference is scoped to its batch, seller, amount in integer paise and INR. A local simulator signs a canonical event payload with a separate private runtime HMAC key. Ingestion verifies the signature and stores immutable observations. Exact event-ID retries replay; conflicting reuse is rejected. Reconciliation computes a view over both sources. A confirmation can arrive before a projection, or before a submitted acknowledgement. Matching a late projection requires no financial rewrite. Distinct confirmation IDs for the same transfer are flagged. The finance desk surfaces missing, mismatched and unmatched observations; sellers see only their own projected transfers and reports for their own store.

Verified through PostgreSQL and Chromium: purchase before enrollment, decline to disburse, keyboard application, independent approval, suspension after period approval, rollback, resubmission, subsequent settlement, early report and late acknowledgement, authentication failure, event-ID conflict, duplicates, absent/wrong references, wrong batch/seller/amount/currency, missing report and unchanged ledger balances. The local report CLI replayed the saved event. A separate applicant received a return, resubmitted and resisted a stale approval. The ₹4,000 purchase, single-order and multi-period recovery suites and immutable ledger regression passed on separate fresh schemas. The first desktop review showed a mismatch without an explicit differing-field label; the updated desk names the differing field beside the reported observation.

Demo scope ends at a signed local simulator and reconciliation against the internal ledger. External provider onboarding, remote webhook transport, bank-statement verification, operational throughput, real-device and independent assistive-technology validation remain outside this evidence. Next operations test: assign and resolve a mismatched-report exception while preserving both observations and their audit history.
