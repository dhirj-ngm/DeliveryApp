# DeliveryApp build checklist

| Chunk | Runnable deliverable | Acceptance check | Status |
| --- | --- | --- | --- |
| 0. Starter | Medusa backend, Next.js storefront, seeded PostgreSQL | Backend health and storefront respond | Smoke tests previously reported passing |
| 1. Commerce trial | Mixed cart and grocery replacement using the synthetic fixture | One order, correct totals and reservations, correct payment adjustment | Passed for mixed checkout and simulated prepaid replacement. Cash on delivery unverified |
| 2. Member and store | Membership Desk, storefront, Inventory Desk, kitchen and grocery queues | Approved member orders. Staff complete the two queues independently. Packing waits for both | Verified. Membership, inventory, storefront checkout, department queues, and scoped staff checks passed. |
| 3. Rider and dispatch | Delivery offers, ETA, handoff, cash collection, delivery and return | A decline reoffers the job. The eight-hour limit survives relogin. A delayed order stays open | Pending |
| 4. Playable order | Isolated test session and simulation worker with a profile for each role | Play as member, rider, or operator. Other roles advance the same order through authenticated actions | Pending |
| 5. Agent and traffic | Local Qwen for scenario decisions and explanations, plus a traffic adapter | Replay a disruption, verify which role acted, and verify model timeout and traffic fallback behavior | Pending |
| 6. Test deployment | Private test URL, synthetic accounts, repeatable scenarios and logs | A tester completes each role walkthrough from a phone | Pending |

## Commerce trial

Use a disposable database and the products and prices in [commerce-fixtures.json](trials/commerce-fixtures.json). The fixture is a trial specification. It uses the starter region for convenience. Configure or verify its stated fee and tax conditions before comparing totals. Record the actual tax and fee if the environment uses different settings.

1. Create the three fixtures as tracked products in the same stock location and sales channel. Record their baseline stock and available quantities.
2. Submit the mixed cart through checkout using a test payment provider. Record the cart and order IDs, both lines, total, and reservations. Fulfill the order and verify the two reserved units leave stocked inventory.
3. Place a separate mixed order. Before fulfillment, simulate a picker reporting the milk unavailable. Request an edit replacing it with oat milk and confirm it as the demo member. Verify stock for the removed line is released and stock for the replacement is allocated before fulfillment.
4. Verify that the revised prepaid total results in a one-unit adjustment under the fixture conditions. For a captured test payment, confirm a partial refund. For a cash-on-delivery run, verify the rider would collect the revised total. Record which payment paths actually ran.
5. Record the date, runtime versions, case ID, order ID, observed totals, inventory deltas, payment outcome, and result. Keep credentials and real contact information out of the record.

## Run record

### 2026-12-09 · Chunk 1 · `club-commerce-v1`

Ran Medusa 2.23.2 core workflows with Node 24.23.0, pnpm 10.11.1, and the existing disposable PostgreSQL 17.12 instance. The fixtures shared the Default Sales Channel and European Warehouse. The Denmark checkout used EUR. A trial shipping option charged €3, and Medusa calculated €0 tax on both orders and on the confirmed edit.

| Case | Cart and order | Observed outcome | Result |
| --- | --- | --- | --- |
| `mixed-checkout` | `cart_01M9BKXJBRETW3T7QQAHW3YJ79` and `order_01M9BKXK2HEHG5T6GJW8XWS4RM` | One order with one €4 milk and one €8 sandwich. Total €15. Checkout reserved one of each. Fulfillment `ful_01M9BKXKEJE5RVH7C3SMT6Y932` consumed both stocked units and left zero reservations for the order. | Pass |
| `replacement-after-checkout` | `cart_01M9BKXKM3AMA80ATA51H94F4S` and `order_01M9BKXM6P4ATYMK6X8J46H2SM` | The separate order started at €15 with one milk and one sandwich reserved. Edit `ordch_01M9BKXME9WZESX6JJZCT68ZEC` previewed €14 while both original reservations stayed in place. Confirmation removed the milk reservation, allocated one oat milk, and preserved the same sandwich reservation. The same order totaled €14. It remained unfulfilled. | Pass |
| Simulated prepaid adjustment | `pay_01M9BKXM920DZNN2QS00VT94WQ` | Medusa's system provider `pp_system_default` recorded €15 captured. After the edit, the payment still had €0 refunded. The trial explicitly ran Medusa's partial refund workflow and verified a €1 refund and €14 net paid. | Pass, simulated |
| Cash on delivery | — | The fixture expects €14 due. No COD checkout, rider collection, or reconciliation was exercised. | Unverified |
| External payments | — | No external gateway capture, refund, webhook, or settlement was exercised. | Unverified |

Inventory is shown as **stocked / reserved / available** at the trial location.

| Stage | Milk | Oat milk | Sandwich |
| --- | --- | --- | --- |
| Baseline | 5 / 0 / 5 | 5 / 0 / 5 | 6 / 0 / 6 |
| Mixed checkout | 5 / 1 / 4 | 5 / 0 / 5 | 6 / 1 / 5 |
| Mixed fulfillment | 4 / 0 / 4 | 5 / 0 / 5 | 5 / 0 / 5 |
| Replacement checkout and edit request | 4 / 1 / 3 | 5 / 0 / 5 | 5 / 1 / 4 |
| Replacement confirmed | 4 / 0 / 4 | 5 / 1 / 4 | 5 / 1 / 4 |

The trial supplied the demo customer's ID to Medusa's confirmation workflow and verified the recorded confirmer matched the order customer. Authenticated storefront approval and customer notifications were outside this run.

The earlier backend config write and database permission errors were resolved with a writable temporary XDG config directory and authorized loopback access. To reproduce, use a freshly migrated and seeded disposable database on `127.0.0.1:55432` with the backend's ignored local environment. The runner refuses to reuse a database containing any trial SKU.

```bash
cd apps/backend
pnpm exec medusa exec ./src/scripts/run-commerce-trial.ts
```

## Chunk 2 membership verification

The membership unit suite exercises nine cases, including missing, suspended, and expired memberships, plus checkout with a cart owned by another customer.

From `apps/backend`, run the following after activating the local Node 24 runtime. Export the separate Git-ignored trial config before running the migration.

```bash
pnpm run test:unit -- --runTestsByPath src/modules/club-membership/__tests__/eligibility.unit.spec.js
set -a
source ./.env.test.local
set +a
XDG_CONFIG_HOME=/tmp/deliveryapp-medusa-config pnpm exec medusa db:migrate
```

For the live check, register two synthetic customers and create a checkout-ready cart assigned to the first. Verify anonymous checkout returns 401 and an authenticated customer without an approved membership receives 403. Sign in as a Medusa admin and approve both customers through `POST /admin/club-memberships` using each customer's ID, a unique membership number, a cardholder name, status `approved`, and a future ISO timestamp for `expires_at`. Verify the second customer receives 404 when completing the first customer's cart. Verify the owner can complete it. Create a fresh cart for the first customer and use the admin endpoint to set a near-future expiration while keeping the membership approved. Wait until the expiration passes, then verify checkout returns 403. Then suspend the membership with a future expiration and verify checkout again returns 403 while the earlier order remains available.

### 2026-12-10 · Chunk 2 · Initial membership backend run

Restored Node 24.24.0 and pnpm 10.11.1 for the Medusa 2.23.2 backend. The existing Git-ignored environment files were retained.

| Check | Actual result |
| --- | --- |
| Membership eligibility and checkout guard unit suite | Passed all 9 tests. |
| Backend TypeScript | `pnpm exec tsc --noEmit` passed. |
| Original disposable PostgreSQL | Authorized TCP connection to `127.0.0.1:55432` returned `ConnectionRefusedError: [Errno 111] Connection refused`. The original data directory, `/tmp/deliveryapp-postgres17/data`, was missing. |
| Medusa membership migration | Medusa reported `connect ECONNREFUSED 127.0.0.1:55432`. Stopped its retry loop. The migration was not applied. |
| Admin membership approval and approved-member checkout | Unverified. No HTTP request was run and no order ID was created. |
| Anonymous, missing, expired, and suspended membership checkout | Unverified over HTTP. The unit suite passed the corresponding eligibility and guard checks. |
| Another customer's cart and access to a pre-suspension order | Unverified over HTTP. The cart-ownership guard passed its unit test. |

### 2026-12-10 · Chunk 2 · Live verification on fresh PostgreSQL

Initialized PostgreSQL 17.12 in a new disposable data directory and bound it to `127.0.0.1:55432`. Ran Medusa 2.23.2 with Node 24.24.0 and pnpm 10.11.1. The Medusa migration command exited successfully, including the membership schema and starter data. The backend used the separate Git-ignored `apps/backend/.env.test.local` configuration. The original local environment files were preserved.

| Check | Observed result |
| --- | --- |
| Backend health and synthetic sign-ins | HTTP 200. The admin and two registered customers authenticated. |
| Anonymous cart completion | HTTP 401. |
| Cart owner without a membership | HTTP 403. The response required an active club membership. |
| Admin approval | `POST /admin/club-memberships` returned HTTP 200 for both customers and persisted the approved status. The owner's eligibility endpoint returned HTTP 200 with `can_shop: true`. |
| Approved customer completing the other customer's cart | HTTP 404 with “Cart not found.” |
| Approved owner completing their own cart | HTTP 200 with an order response. Order ID `order_01M9G390960V5MXNRZKYDAEFS7`. Checkout used Medusa's simulated system payment provider. |
| Expired approved membership | Admin update returned HTTP 200. After the expiry passed, eligibility returned HTTP 200 with `can_shop: false`, and completion of a fresh cart returned HTTP 403. |
| Suspended membership with future expiry | Admin suspension returned HTTP 200. Eligibility returned HTTP 200 with `can_shop: false`, and fresh-cart completion returned HTTP 403. |
| Order placed before suspension | The suspended customer's authenticated `GET /store/orders` returned HTTP 200 and included the same order ID. The order-detail request also returned HTTP 200 for that order. |

### Membership Desk UI

Open **Customers → Membership Desk** in Medusa Admin at `/app/club-memberships`. Search for a registered customer by name or email, open their membership, and approve, renew, or suspend it. The expiry calendar uses midnight UTC.

To verify the UI in the trial workspace, sign in as a Medusa admin, search for a synthetic customer with no membership, then approve that customer. Search again, verify the saved values, update the expiry, and suspend the membership. Verify the badge changes and the affected customer's checkout is denied. The membership API uses Medusa admin authentication. A dedicated approver role is still pending.

The admin build passed with `HMR_PORT=24678 pnpm exec medusa build --admin-only` from `apps/backend`. Setting the HMR port skips the automatic port discovery that failed with `uv_interface_addresses` in the managed workspace.

### Store Order Queue

Open **Orders → Store Order Queue** at `/app/club-order-queue`. Use the Groceries and Kitchen views to prepare each department's lines. The Packing overview reflects both departments. Products are classified by the `department` value in product metadata (`groceries` or `kitchen`). The commerce trial fixtures already include these values. Existing products without a department appear as unassigned and block packing.

Readiness is stored as an order metadata value per department. Queue updates serialize per order and use Medusa's update workflow. If order lines or quantities change, readiness for the changed department must be confirmed again. The queue uses existing Medusa admin access. Department-specific staff permissions are pending.

Live check in the trial workspace:

1. Place or identify a pending synthetic mixed order with one classified grocery item and one classified kitchen item. Open the queue and confirm each item appears under its own department.
2. Mark groceries ready. Confirm Packing overview remains pending. Mark kitchen ready, refresh, and confirm the order remains ready for packing.
3. Change one department's quantity through an order edit. Confirm only that department returns to pending. Submit its old readiness marker and verify HTTP 409. Confirm the updated lines to restore readiness.
4. Record the order ID, HTTP results, and browser observations.

Verification in the managed workspace: 12 unit tests passed. The admin bundle compiled with the configured HMR port.

### 2026-12-10 · Chunk 2 · Membership Desk and Store Order Queue live run

Ran the current workspace in headless Chromium against Medusa 2.23.2 and the disposable PostgreSQL instance at `127.0.0.1:55432`. The verified mixed order was `order_01M9G4MTZGP5FM05BJ8T0944KV`. It contained one Milk 1 L under Groceries and one Grilled vegetable sandwich under Kitchen. The synthetic products used the fixture prices and department metadata. Checkout used Medusa's simulated system provider.

| Check | Actual result and browser observation |
| --- | --- |
| Membership search, approval, and renewal | Browser admin sign-in, customer search, and membership lookup returned HTTP 200 as observed by Chromium. The badge changed from **No membership** to **Active**. Approval and expiry update each returned HTTP 200. Searching again confirmed the saved membership number, cardholder name, and renewed expiry at midnight UTC. |
| Approved checkout and suspension | Approved checkout returned HTTP 200 with the mixed order. The browser suspension confirmation returned HTTP 200, and a fresh search showed **Suspended**. Completing a second cart as that customer returned HTTP 403. |
| Department separation | Queue read returned HTTP 200. Groceries showed only milk and Kitchen showed only the sandwich, each at quantity one. |
| Packing gate and persistence | The Groceries readiness update returned HTTP 200 and Packing showed **Preparation pending**. The Kitchen update returned HTTP 200. Packing showed **Ready for packing**, including after a refresh that returned HTTP 200. |
| Quantity edit and stale marker | Beginning, updating, requesting, and confirming the order edit each returned HTTP 200. Increasing milk from one to two put only Groceries back into preparation. Kitchen stayed **Ready**, and Packing returned to **Preparation pending**. Submitting the old Groceries marker returned HTTP 409. |
| Reconfirm updated lines | The Groceries readiness update returned HTTP 200 and restored **Ready for packing** in the browser and on a fresh queue read. |

An initial browser attempt timed out at the suspension confirmation because the automation targeted the wrong dialog role. That attempt left an additional synthetic order, `order_01M9G4KKBJBYVVN9JKZMH0KXQC`, in the disposable database. The rerun used the correct confirmation control and passed all checks above.

### Inventory Desk progress

Product details in Medusa Admin now include a **Store department** control. Assigning Groceries or Kitchen uses the existing product update API and controls how the product appears in the Store Order Queue, including on open orders. For the browser check, assign a synthetic product, refresh and confirm the assignment persists, then verify a pending order containing it appears in the selected department. Check that unrelated product metadata survives the update.

The dedicated Inventory Desk now adds stock and availability controls. See the release check below.

### Chunk 2 release check

- **Inventory Desk** is under **Inventory → Inventory Desk**. Search for a product to publish or unpublish it. Open the product to edit its listing or set its department. Search by inventory name or SKU to adjust units on hand at an existing stock location. Use **Manage listings** for new products or removal.
- **Member storefront** requires an approved current membership for catalog pages, catalog APIs, and checkout. Existing order history stays available after suspension. The product search index includes Groceries and Prepared Food filters.
- **Checkout** requires an address and a delivery shipping option. It offers simulated online payment and cash on delivery. Medusa records capture for a simulated prepaid order. Cash orders create an authorized payment record, and collection belongs to the rider handoff in Chunk 3.
- **Staff roles** can be enabled with a local `CLUB_STAFF_ROLES` mapping from actual Medusa user IDs to `manager`, `membership`, `inventory`, `groceries`, `kitchen`, or `packing`. Include a manager. When omitted, the existing single-admin demo workflow remains available.

Use the PostgreSQL-enabled workspace and run `pnpm exec medusa db:migrate` from `apps/backend` to register the cash-on-delivery provider with existing regions. Then start Medusa and the storefront. Use synthetic accounts and catalog items.

1. Open Inventory Desk. Find a synthetic grocery SKU and update its stocked quantity. Refresh and verify available stock reflects the adjustment while reservations are unchanged. Unpublish the product and verify it disappears from approved-member search. Republish it.
2. As an anonymous visitor and then a suspended member, try the catalog URL and API. Confirm access is denied. Confirm the suspended member can still access an earlier order.
3. As an approved member, browse the Groceries and Prepared Food filters. Complete a mixed order with a street address and simulated prepaid payment. Verify the recorded capture. Complete a second order with cash on delivery. Verify the provider ID and zero captured amount. Attempt checkout with a pickup shipping option and confirm rejection.
4. With the staff role map enabled, verify a kitchen account can mark kitchen items ready, receives 403 for grocery readiness and membership approval, and sees only its queue view. Verify an inventory account can update stock and a packing account can see readiness. Complete the mixed-order walkthrough and record its order IDs and HTTP outcomes.

The Membership Desk and original Store Order Queue browser run already passed. The checks above cover the newer inventory, catalog, delivery, payment, and scoped-role changes.

Earlier build evidence: 27 backend unit tests passed, the Medusa backend and Admin production bundle built with `HMR_PORT=24678`, and the storefront TypeScript check passed.

### 2026-12-10 · Chunk 2 · Release run

Used Node 24.24.0, pnpm 10.11.1, Medusa 2.23.2, Next.js 16.3.8, and disposable PostgreSQL 17.12. The cash-on-delivery migration passed. The default Turbopack build failed while binding a worker port with `Operation not permitted (os error 1)`. The Webpack production build (`pnpm exec next build --webpack`) passed with Medusa running and the trial publishable key configured. Live storefront checks used that production build via `next start`.

| Check | Actual result |
| --- | --- |
| Inventory Desk | A manager searched for the synthetic grocery SKU, saved stock, and reloaded the desk. The update returned HTTP 200. Stocked units went from 12 to 15 and available from 10 to 13, with 2 reserved throughout. The scoped inventory account then updated stock over HTTP 200 to 16, with 14 available and 2 reserved. |
| Catalog publication and departments | Unpublish and republish in the manager's browser each returned HTTP 200. Approved-member search returned HTTP 200, omitted the draft product, and showed it after republishing. The Groceries and Prepared Food filters each showed the matching synthetic item. |
| Catalog access and order history | Anonymous and suspended requests to `/dk/store` returned HTTP 303 to the account page. The storefront search API and Medusa products API returned HTTP 401 for anonymous requests and HTTP 403 for suspended requests. The suspended shopper's order history returned HTTP 200 and included the earlier prepaid order. |
| Simulated prepaid checkout | Production storefront submission returned HTTP 200. Order `order_01M9G6Z4AWZFWQH5P6EA3H89MZ` totaled €22. Provider `pp_system_default` recorded €22 captured and a `completed` collection. |
| Cash on delivery checkout | Production storefront submission returned HTTP 200. Order `order_01M9G6Z6J5EZ6SWSK1XNSHPYJK` totaled €22. Provider `pp_club-cash_default` recorded an `authorized` collection with €0 captured. Rider collection is pending Chunk 3. |
| Pickup rejection | Completion of a checkout-ready cart with a synthetic pickup option returned HTTP 400. Medusa required delivery to a street address. |
| Scoped staff APIs | Kitchen marked its own department ready with HTTP 200 and received HTTP 403 for grocery readiness and membership approval. Groceries marked its own department ready with HTTP 200. The packing account read the same prepaid order with HTTP 200 both before and after the grocery update and observed packing change from pending to ready. |
| Scoped staff browser | **Blocked for Inventory, Kitchen, and Packing.** Admin shell bootstrap requests, including `GET /admin/stores`, `GET /admin/modules`, and `GET /admin/layouts/sidebar/configuration`, returned HTTP 403 and triggered the React Router error boundary. The scoped inventory edit, kitchen-only view, and packing browser view could not be completed. |

The initial verification attempt left two extra synthetic orders in the disposable database, `order_01M9G6W8VD1VXTZWJ5ZWCPGN9T` and `order_01M9G6WB2F2HGGWH97MZWV9EY7`. The scoped browser failure stopped that release attempt before commit.

### Scoped Admin shell fix

The scoped role guard now permits authenticated, configured staff to read the three Admin bootstrap endpoints observed in the failing Chromium run: `/admin/stores`, `/admin/modules`, and `/admin/layouts/sidebar/configuration`. Other layout endpoints and shell writes remain subject to the existing role rules.

Rerun the scoped browser portion only. Sign in from the desk URLs `/app/club-inventory` and `/app/club-order-queue`. Confirm the bootstrap requests return 200 and the desk renders. Verify Inventory can save stock, Kitchen sees and can update its own queue, and Packing can read readiness. Keep the existing API denial checks for membership writes and cross-department readiness. The storefront build and prior checkout checks already passed in the release workspace.

#### 2026-12-10 · Scoped Chromium rerun

Reused the synthetic cash-on-delivery order `order_01M9G6Z6J5EZ6SWSK1XNSHPYJK` on the disposable database. All three scoped accounts signed in and rendered their desks. In each authenticated Chromium session, `GET /admin/stores`, `GET /admin/modules`, and `GET /admin/layouts/sidebar/configuration` returned HTTP 200.

| Role or check | Actual result |
| --- | --- |
| Inventory | Opened Inventory Desk, found the grocery SKU, and saved stock. `POST /admin/inventory-items/:id/location-levels/:locationId` returned HTTP 200. Reload confirmed stocked units increased from 16 to 17, available units from 14 to 15, and reservations stayed at 2. |
| Kitchen | Only the Kitchen view and kitchen line were visible. Marking its own line ready via `POST /admin/club-order-queue/:id` returned HTTP 200 and displayed **Ready**. |
| Kitchen denial checks | Posting a grocery readiness marker to `/admin/club-order-queue/:id` returned HTTP 403. Posting to `/admin/club-memberships` also returned HTTP 403. |
| Packing | `GET /admin/club-order-queue` returned HTTP 200. Only **Packing overview** was available. It showed Kitchen as ready and the overall order as **Preparation pending** while Groceries remained pending. |

Other Admin shell requests still returned HTTP 403, including `GET /admin/layouts/configurations`, `GET /admin/layouts/topbar/configuration`, and `GET /admin/notifications`. Chromium reported no desk errors or error-boundary failures. The scoped release checks passed.
