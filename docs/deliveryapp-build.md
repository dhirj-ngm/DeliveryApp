# DeliveryApp build checklist

| Chunk | Runnable deliverable | Acceptance check | Status |
| --- | --- | --- | --- |
| 0. Starter | Medusa backend, Next.js storefront, seeded PostgreSQL | Backend health and storefront respond | Smoke tests previously reported passing |
| 1. Commerce trial | Mixed cart and grocery replacement using the synthetic fixture | One order, correct totals and reservations, correct payment adjustment | Passed for mixed checkout and simulated prepaid replacement. Cash on delivery unverified |
| 2. Member and store | Membership Desk, storefront, Inventory Desk, kitchen and grocery queues | Approved member orders. Staff complete the two queues independently. Packing waits for both | Verified. Membership, inventory, storefront checkout, department queues, and scoped staff checks passed. |
| 3. Rider and dispatch | Delivery offers, ETA, handoff, cash collection, delivery and return | A decline reoffers the job. The eight-hour limit survives relogin. A delayed order stays open | Passed the live synthetic release check on disposable PostgreSQL and Chromium. |
| 4. Playable order | Isolated test session and simulation worker with a profile for each role | Play as member, rider, or operator. Other roles advance the same order through authenticated actions | Passed the concurrent prepaid Member and cash Rider live checks, including off-group isolation. |
| 5. Agent and traffic | Local Qwen for scenario decisions and explanations, plus a traffic adapter | Replay a disruption, verify which role acted, and verify model timeout and traffic fallback behavior | Demo verified with Qwen, rules fallback, provisional Lucknow coverage, and OSRM checkout-to-delivery. Live traffic remains pending. |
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

## Chunk 3 delivery and rider plan

| Step | Deliverable | Acceptance check |
| --- | --- | --- |
| 3.1 Packing handoff | Confirm packed from the Packing overview and persist one delivery job per order | An incomplete or stale order is rejected. A ready order becomes Awaiting rider. A retry preserves the job ID. |
| 3.2 Rider trip | Rider sign-in, offer and acceptance, pickup, collection, delivered | A synthetic rider accepts an offer, picks up the bags, confirms collection for cash, and completes delivery. |
| 3.3 Dispatch | One offer at a time, decline and timeout, standby capacity, eight cumulative login hours, ETA updates | Simulated traffic or a declined offer changes the assignment. The one-hour target can slip without automatically canceling the order. |
| 3.4 Exceptions | Unreachable member reporting, desk instructions, return handoff, member order timeline | A rider can report a disruption and return the bags without canceling. Staff can trace the order decision. |

### Packing handoff verification

The Packing view now shows **Confirm packed** once all applicable departments are ready. Only packing staff and managers can confirm it. The delivery job records the order ID, the confirmed item fingerprint, the staff user, and the packing time. A unique order constraint and per-order lock prevent duplicate jobs. If an order changes, the old packing confirmation no longer applies to the current contents. Later dispatch must validate the current packing fingerprint before offering the job.

Use a disposable database in the PostgreSQL-enabled workspace. Run `pnpm exec medusa db:migrate` from `apps/backend` to apply the initial delivery job migration. Create a mixed order or reuse an unfulfilled synthetic one. Using scoped packing credentials, verify the endpoint rejects an order while either department is pending, then confirm packing in the browser after both are ready. Refresh and verify **Packed · Awaiting rider**. Replay the same confirmation and compare job IDs. Edit the grocery quantity and confirm readiness and packing are required again. Confirm Kitchen receives 403 from the packing endpoint.

An earlier session was blocked by `EPERM` on the PostgreSQL connection. The live run below supersedes that result.

### Chunk 3 release check

The Rider Desk and Order Monitoring Desk share the responsive Medusa Admin route `/app/club-delivery`. Add synthetic Medusa users with roles `rider` and `dispatch` to the existing local `CLUB_STAFF_ROLES` map, preserving the manager and packing accounts. Riders see only their assigned jobs. The storefront confirms the current estimate at checkout and polls the member's order timeline.

The demo uses club time in Asia/Kolkata, 20-minute normal travel and 35-minute evening travel from 17:00 to 21:00. Riders enter their simulated time to the club at **Start shift**. **End shift** pauses the work clock and signing back in does not reset recorded usage. The daily limit is eight hours. A shift does not carry into a new club day. Dispatch checks jobs every 15 seconds and defaults to two simultaneous trips and three in evening traffic. Change the caps through `CLUB_RIDER_CAP` and `CLUB_RIDER_SURGE_CAP` in the ignored trial environment if needed. Checkout estimates include prep, available rider time, travel, and the waiting queue.

Use Node 24 and pnpm 10.11.1. Restore the disposable PostgreSQL instance, run migrations from `apps/backend`, start Medusa with `HMR_PORT=24678`, and run the storefront using its prior Webpack setup. Keep trial role and database configuration in ignored local files. Record the server, browser, IDs, and API outcomes for these cases.

1. Run the packing handoff verification above. Protect the first order from unrelated synthetic traffic during its checks so job IDs can be compared reliably.
2. Place a synthetic cash order from the member storefront. Mark both departments ready, pack, and start two rider shifts. Verify the nearest eligible rider gets the first offer. Decline it, verify the second rider is offered, then accept and pick up. Check order inventory and fulfillment, verify the member sees **Out for delivery**, verify delivering before cash returns 409, record the simulated cash capture, and replay the collection request to check there is only one capture. Mark delivered and confirm the member sees **Delivered**. Use two separate authenticated rider contexts to confirm another rider cannot modify the job or see its address.
3. Repeat checkout with simulated prepaid. Confirm delivery succeeds with no cash capture by the rider. Exercise an expired offer and a rider close to eight cumulative hours. Use synthetic shift timestamps if needed. Verify a shift restart preserves accumulated time, the scheduler skips a rider without enough remaining time, and a checkout estimate above 60 minutes still permits an order.
4. Report an unreachable member after pickup. Confirm the monitoring desk sees the report and the rider sees a deadline. Verify a desk-directed return and an unanswered return after the cutoff using disposable fixture timestamps if needed. Confirm the rider returns the bags, the order stays open, and the timeline records the handoff. Check the response window before and after the 75-minute cutoff. Dispatch can requeue the same returned bags or resolve exceptions through staff tools.
5. Check the member cannot read another member's delivery, and a rider cannot access membership approval, order cancellation, or dispatch actions. Record any runtime failures separately from the completed build.

The feature uses the starter's shared worker and local locking for the single-process demo. Live routing, model-assisted role simulation, deployment, and the full member cancellation and substitution screens remain later work.

Earlier build evidence: 48 backend unit tests passed. The Medusa backend and Admin builds and storefront TypeScript passed.


#### 2026-12-11 · Chunk 3 live release run

**Passed all five live scenarios.** The earlier temporary database directory was gone. A fresh disposable PostgreSQL 17.12 instance listened on `127.0.0.1:55432`. Medusa 2.23.2 migrations and the starter seed completed with Node 24.24.0 and pnpm 10.11.1. Medusa ran with `HMR_PORT=24678`, and Next.js used a successful Webpack production build via `next start`. Existing environment files were preserved. The separate ignored trial config included manager and packing roles along with two rider accounts and dispatch. Packing, both riders, and dispatch signed in through separate Chromium contexts, with each session request returning HTTP 200.

| Scenario | Order ID | Delivery job ID |
| --- | --- | --- |
| Packing handoff and desk-directed return | `order_01M9K4752ND4X381KZ836F7GSS` | `01M9K4770YMKHVG0XQ3C94SX3H` |
| Cash delivery and offer reassignment | `order_01M9K47Q7SFYQC5EBGEVQ5CETB` | `01M9K47QWK7QPENNXE4BQREZWC` |
| Prepaid delivery, expired offer, and shift limit | `order_01M9K48QYB837D9E02XFFJ9PJZ` | `01M9K48RKK060AGDEABVVT44JY` |
| Unanswered return after the cutoff | `order_01M9K49Y7GRNT3NTNY6TXVJT1X` | `01M9K49Z37J36SBREHGP6AZGYV` |

| Check | Observed result |
| --- | --- |
| Packing handoff | The member checked out with a 70-minute estimate (HTTP 200). Packing before department readiness returned HTTP 409. Kitchen's packing request returned HTTP 403. Both departments marked ready with HTTP 200. Browser packing returned HTTP 200, and **Packed · Awaiting rider** persisted after refresh. An identical replay returned HTTP 200 with the same job ID. Increasing grocery quantity from one to two invalidated grocery readiness and packing, while Kitchen stayed ready. Packing before reconfirming readiness and submitting the old fingerprint each returned HTTP 409. Repacking with the current fingerprint returned HTTP 200 and reused the job ID. |
| Cash offer, pickup, and delivery | Checkout returned HTTP 200. With both riders on shift, the two-minute rider got the first offer, declined with HTTP 200, and the 12-minute rider got the next offer and accepted with HTTP 200. Pickup returned HTTP 200 and recorded a shipped fulfillment. Grocery stocked/reserved went from 18/1 to 17/0, and Kitchen from 19/1 to 18/0. Member order detail returned HTTP 200 and showed **Out for delivery**. Delivering before collection returned HTTP 409. Collection and its replay returned HTTP 200 and left one €22 capture. Delivery returned HTTP 200 and member tracking showed **Delivered**. |
| Prepaid delivery, expiry, and shift limit | Checkout returned HTTP 200. After relogin and shift restart, the near-limit rider retained under ten minutes of remaining time. The scheduler skipped that rider and offered the order to the other rider. Acceptance of the expired offer returned HTTP 409 and the scheduler logged `offer_expired` and requeued the job. Restart at eight cumulative hours returned HTTP 409. Dispatch reoffer, rider acceptance, pickup, and delivery returned HTTP 200. Attempted cash collection returned HTTP 409. The single €22 simulated prepaid capture was unchanged, and the member saw **Delivered**. |
| Desk-directed return before cutoff | Reporting the unreachable customer returned HTTP 200. Monitoring showed **Customer unreachable**, and the Rider Desk displayed the response deadline. Dispatch retry before cutoff returned HTTP 200. After a second report, dispatch directed return and the rider confirmed handoff, both HTTP 200. Member tracking returned HTTP 200 with a return event, and the Medusa order remained `pending`. |
| Unanswered return after cutoff | Checkout, pickup, and the unreachable report returned HTTP 200. Aging the synthetic order past 75 minutes produced a five-minute response window. After the test deadline passed, dispatch retry returned HTTP 409 and the scheduler moved the job to returning. Rider handoff returned HTTP 200, the member saw **Back at the club · Staff reviewing**, and the Medusa order remained `pending`. Dispatch requeued the same job with HTTP 200. |
| Permission denials | The first rider's offer had no address before acceptance. After the second rider accepted, only that rider's job list exposed the delivery address. The other rider's pickup returned HTTP 404. Rider dispatch action, membership approval, and order cancellation requests returned HTTP 403. Another member's tracking request returned HTTP 404. |

Shift usage, offer expiration, and the unanswered response deadline were advanced using timestamps scoped to disposable trial records. No runtime failure blocked the walkthrough.


## Chunk 4 playable demo

The scenario planner covers prepaid, cash, and unreachable-customer runs. It proposes actions for synthetic roles from the current order state and leaves the selected human role in control. The order and delivery APIs remain the writers.

1. Add isolated runs with a selected human role, a single synthetic order, and a distinct set of actor identities per run.
2. Connect the worker to the existing authenticated checkout, preparation, packing, and delivery APIs. Persist progress and guard execution against stale state and duplicate actions.
3. Add a role picker and run status screen. Verify member, staff, and rider walkthroughs with synthetic accounts in the disposable environment. Include concurrent runs and confirm their actors and orders stay separate.

The Chunk 3 live report is recorded above. Its changes are still in the worktree at the start of this Chunk 4 work.

The one-action executor routes readiness, packing, delivery, and prepared-cart checkout through each synthetic actor's own request transport. A missing actor pauses the action. Run persistence and worker scheduling are covered by the live test below. Synthetic actor provisioning uses local configuration.

### Demo run persistence and role picker

Medusa managers can create a run at **Demo Runs** (`/app/club-demo-runs`). The selected role and scenario persist under the authenticated manager's ID. The optional order reference has a unique index so an order can belong to at most one run. The page lists only the signed-in manager's runs and shows **Awaiting actor setup** before an order exists.

The run table migration is included. The concurrent run record below verifies creation and reload in the manager browser. With disposable PostgreSQL, apply migrations, create two runs with different roles, reload the desk, and confirm the choices persist. Use separate manager identities to verify each sees only their own runs. The worker uses preconfigured synthetic actors to assign an order and advance the run as described below.

### Run two playable demos

The worker runs every 15 seconds when `CLUB_DEMO_CONFIG` is configured. It gives each run one previously unused actor group. It looks for the dedicated member's own order when the member is human. For other roles it prepares a synthetic cart, persists the cart ID, and completes checkout with the member's authenticated request. The planner runs one action per tick. The packing and delivery APIs restrict configured demo staff to the group's order, and dispatch reserves demo riders for their own group's orders.

Set `CLUB_DEMO_CONFIG` as JSON in the existing ignored trial configuration:

- `origin` is the Medusa origin, such as `http://127.0.0.1:9000` without a trailing slash.
- `publishable_key` is the test sales channel key.
- `groups` contains distinct entries with a `key` and an `actors` object containing `member`, `groceries`, `kitchen`, `packing`, `rider`, and `dispatch`. Each actor has its Medusa `id` and a matching bearer `token` from its normal login. Each member needs active club membership. Add the staff IDs and roles to the existing local `CLUB_STAFF_ROLES` map, preserving the manager. Use separate synthetic users for each group.
- `cart` contains `region_id`, `sales_channel_id`, `shipping_option_id`, `items` (array of `variant_id` and `quantity`), and a synthetic `address` with `first_name`, `last_name`, `address_1`, `city`, `postal_code`, `country_code`, and optional `phone`. Use the existing classified milk and sandwich fixtures. All credentials stay outside Git.

Apply both Demo Run migrations to a disposable database, start Medusa and the storefront in their previous trial configuration, and open **Demo Runs** as a manager. Create a prepaid run with Member as the human role and a cash run with Rider as the human role. Check each acquired a distinct group. Sign in as the corresponding human actor in a separate browser context. Place the mixed order as the first member, then confirm that preparation, packing and delivery advance without intervention. Start the second rider's shift, accept the assigned offer, pick up, confirm cash, and deliver. Verify the simulator placed and prepared its order while leaving every rider action to the human. Check off-group preparation and delivery attempts fail with 404 and the dispatcher assigns only the reserved rider.

Also test the unreachable scenario if a third group is available. Each group is single-use for this trial. Account registration, token refresh, and group resets are outside the current worker. Record group keys, order IDs, observed actions, and HTTP outcomes without tokens or passwords.


#### 2026-12-11 · Chunk 4 concurrent playable demo run

**Passed both requested demos.** Reused the disposable Chunk 3 PostgreSQL 17.12 instance and its classified milk and sandwich variants. Both Demo Run migrations completed. Used Node 24.24.0, pnpm 10.11.1, Medusa with `HMR_PORT=24678`, and the Webpack production storefront. Two distinct six-actor groups were configured in the ignored trial environment, with previous staff roles preserved. The manager, human Member, and human Rider used separate Chromium contexts.

| Run | Group | Run ID | Order ID | Delivery job ID |
| --- | --- | --- | --- | --- |
| Prepaid · Human Member | `chunk4-1-8b29fe87` | `01M9K5K4KH5E8BAKR3EBFEAQAQ` | `order_01M9K5KQNZ1VG8G0SKG435YV71` | `01M9K5MSTZANZ96SCNZ2KDK489` |
| Cash · Human Rider | `chunk4-2-8b29fe87` | `01M9K5K5WA84RKWS6F8B0AJX6T` | `order_01M9K5KG00J5Q1FJMM6C015NY2` | `01M9K5MSXG4949YDNRB0QXJS8E` |

| Check | Actual result |
| --- | --- |
| Manager run creation and persistence | Both browser submissions to `POST /admin/club-demo-runs` returned HTTP 201. The role and scenario labels persisted on reload. Manager run reads returned HTTP 200 and showed distinct group claims. |
| Prepaid Member and simulated staff | When the worker had created the other run's cash order, the Member run still had no cart or order. Human storefront sign-in and checkout returned HTTP 200. The worker linked the exact human-created order, completed both departments and packing with HTTP 200, then used the group's reserved rider to accept, pick up, and deliver. The retained single prepaid capture and the member's **Delivered** timeline were verified. Order detail returned HTTP 200. |
| Cash Rider and simulated member | The worker's authenticated checkout, both department updates, and packing returned HTTP 200. The packed job remained unassigned through another worker tick while the human Rider was off shift. After human shift start the offer went only to that group's rider. The job stayed offered, accepted, picked up with cash due, and picked up after collection through separate worker ticks until each human action. Browser shift start, acceptance, pickup, collection confirmation, and delivery each returned HTTP 200. One cash capture was recorded. |
| Group isolation | Each order belonged to its own configured member, both packing records used their respective packing actors, and the delivery jobs used their respective reserved riders. Both scoped preparation list requests returned HTTP 200 and contained only the corresponding order. The cash Rider's delivery list returned HTTP 200 and contained only that job. |
| Off-group preparation and delivery | In both directions, a grocery actor's `POST /admin/club-order-queue/:id` against the other order returned HTTP 404, “Order not found.” A rider's off-group acceptance request to `POST /admin/club-delivery` returned HTTP 404, “Delivery job not found.” |

The first browser attempt timed out at cash collection because the automation omitted the **Confirm collection** dialog action. Reopening the same Rider Desk as the same actor and confirming the dialog completed that same order. No application blocker remained. The optional unreachable playable demo was untested because this run provisioned two groups.

## Chunk 5 locality and Qwen

Pickup candidate is the user-supplied Nominatim listing for Flipkart Wholesale, Sultanpur Road, Marhar Mau Khurd, Lucknow 226030. Treat Ansal City and Sushant Golf City as the requested coverage names, with overlap permitted. Use a confirmed GeoJSON footprint and a pin at the pickup gate. Keep the address as a reference until the coordinates and boundary are confirmed.

The authenticated estimate endpoint accepts `lat` and `lon`, checks a configured Polygon or MultiPolygon, and rejects outside pins. OSRM supplies a base road duration with a synthetic fallback when unavailable. Checkout supports entering a pin or using browser location. With pin enforcement enabled, the API rejects a missing or out-of-area pin. The pin is copied to the order and dispatch uses the OSRM road leg when available. A draggable map pin remains future UI work. OSM road data supplies baseline routing. Live traffic needs a separate traffic source.

The worker can ask local Ollama `qwen3:1.7b` to pick among eligible synthetic actions. The prompt includes the scenario and action names. A timeout or invalid response falls back to the existing planner. Set the Ollama origin in the ignored trial environment and run a mixed order with both synthetic departments pending. Verify the Qwen selection in the worker log, then stop Ollama and verify a second run still progresses.

### Lucknow demo fixture

The pickup is now pinned to OSM node 10902345006 (26.79929° N, 81.00399° E) via the Mapcarta listing. [lucknow-locality.json](trials/lucknow-locality.json) includes a hand-drawn demo footprint, two sourced public landmarks, and one outside test pin. Load it into `CLUB_LOCALITY_CONFIG` for the disposable trial. The full proposed township also has a UP RERA layout reference. Its boundary has not been georeferenced or enabled for delivery. The pickup remains the shop marker until the loading gate is verified.

The live estimate check below records OSRM road durations and the separate application ETA.

Fixture verification checks the pickup, both inside landmarks, and the outside pin using the application boundary code. All 64 backend unit tests passed. An earlier workspace could not resolve the external OSRM host or connect to local Ollama.


### 2026-12-12 · Chunk 5 live run

The earlier temporary PostgreSQL data was unavailable, so this run used a fresh disposable PostgreSQL 17.12 instance on `127.0.0.1:55432` with Node 24.24.0, pnpm 10.11.1, and the existing Medusa migrations. The separate Git-ignored trial config loaded `docs/trials/lucknow-locality.json`. The original local environment files were preserved. The test used the public Project OSRM router and the approved synthetic member.

| Fixture pin | Live route and estimate | With router unreachable |
| --- | --- | --- |
| Lulu Mall | OSRM road duration 231.7 seconds. HTTP 200, 55-minute ETA, `osm_osrm`. | HTTP 200, 70-minute ETA, `synthetic`. |
| Ansal Green Belt | OSRM road duration 167.9 seconds. HTTP 200, 55-minute ETA, `osm_osrm`. | HTTP 200, 70-minute ETA, `synthetic`. |
| Outside test pin | HTTP 422, `eligible: false`. | HTTP 422, `eligible: false`. |

The ETA includes the simulated rider wait. The routing failure was tested with a configured loopback destination with no listener.


| Worker mode | Run ID | Order ID | Observed result |
| --- | --- | --- | --- |
| Local Ollama `qwen3:1.7b` | `01M9MTNT8DEJH0W8F2PMQWC6D2` | `order_01M9MTP76S7WXVETEAWKC3HPH5` | Run creation returned HTTP 201. The worker logged “Qwen selected mark_ready for groceries” for this run. Checkout, both department updates, and packing returned HTTP 200. The scoped queue confirmed both departments ready and the order packed. |
| Ollama disabled | `01M9MTRBZV42YHQGCSQT2S0WRR` | `order_01M9MTRG37V5MD1EMCBDTA196T` | Ollama was stopped and Medusa restarted without its origin. A loopback request returned `ECONNREFUSED`. A fresh run returned HTTP 201. Checkout, both department updates, and packing returned HTTP 200. Its separate mixed order reached both departments ready and `confirm_packing`, confirmed by an HTTP 200 scoped queue read. |

The CPU model's cold probe took 8,435 ms and its warm probe took 527 ms. The model was warmed before the worker check because the application has a four-second selection timeout. The second routing-failure check still returned `synthetic` for both eligible pins (80 minutes with one packed order waiting) and HTTP 422 for the outside pin.

After restoring live OSRM with Ollama still disabled, both inside pins returned HTTP 200 with `osm_osrm` and a 70-minute ETA with two packed orders waiting. The outside pin still returned HTTP 422.

All requested live checks passed. The selected pin still needs to be carried through checkout and dispatch. This run verified baseline road routing through OSRM.


### Lucknow checkout-to-delivery verification

Set `CLUB_REQUIRE_DELIVERY_PIN=true` in the ignored locality trial configuration to require a pin for every checkout. Saving the shipping address again clears the earlier pin. The storefront supports current location and coordinate entry with an OpenStreetMap reference. Synthetic runs with automatic checkout can set `cart.delivery_pin` in `CLUB_DEMO_CONFIG` when the requirement is enabled.

The disposable API trial returned 400 for a missing pin and 422 for the outside fixture pin. Checkout accepted the Lulu Mall fixture pin and carried it into order `order_01M9MV60E62S99AA9T1AXAW00B`. Delivery job `01M9MV8KS362VN36ZMKE8C1HA7` recorded a four-minute OSRM travel leg at offer and pickup. A scoped synthetic rider accepted, picked up, and delivered it, and member tracking returned Delivered. An earlier successful checkout during the test left another synthetic order after the verification script initially queried order metadata through the member API. That metadata was confirmed through the authenticated Admin API on the recorded rerun.

The layout fixture is provisional. Production use still needs the full township boundary and confirmation of the shop's loading entrance. Live traffic remains separate from the OSRM road estimate.

Chromium on the Webpack production storefront rejected the outside coordinate, saved the Lulu Mall coordinate, and retained the pin after reload. The build used the publishable key for the current disposable database. All 64 backend unit tests passed.
