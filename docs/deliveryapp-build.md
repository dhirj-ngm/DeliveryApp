# DeliveryApp build checklist

| Chunk | Runnable deliverable | Acceptance check | Status |
| --- | --- | --- | --- |
| 0. Starter | Medusa backend, Next.js storefront, seeded PostgreSQL | Backend health and storefront respond | Smoke tests previously reported passing |
| 1. Commerce trial | Mixed cart and grocery replacement using the synthetic fixture | One order, correct totals and reservations, correct payment adjustment | Passed for mixed checkout and simulated prepaid replacement. Cash on delivery unverified |
| 2. Member and store | Membership Desk, storefront, Inventory Desk, kitchen and grocery queues | Approved member orders. Staff complete the two queues independently. Packing waits for both | Pending |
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
