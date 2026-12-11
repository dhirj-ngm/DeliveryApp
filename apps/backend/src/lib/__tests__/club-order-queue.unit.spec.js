import { packingFingerprint, summarizeQueueOrder } from "../club-order-queue"

const products = new Map([
  ["milk", { id: "milk", metadata: { department: "groceries" } }],
  ["meal", { id: "meal", metadata: { department: "kitchen" } }],
])

const order = {
  id: "order_test",
  status: "pending",
  items: [
    { id: "line_milk", product_id: "milk", title: "Milk", quantity: 1 },
    { id: "line_meal", product_id: "meal", title: "Sandwich", quantity: 1 },
  ],
}

function readyMetadata() {
  const { groups } = summarizeQueueOrder(order, products)
  return Object.fromEntries(
    groups.map(({ department, fingerprint }) => [
      `club_queue_${department}`,
      fingerprint,
    ]),
  )
}

test("a mixed order waits until both departments are ready", () => {
  const metadata = readyMetadata()
  expect(
    summarizeQueueOrder(
      {
        ...order,
        metadata: { club_queue_groceries: metadata.club_queue_groceries },
      },
      products,
    ).ready_for_packing,
  ).toBe(false)
  expect(
    summarizeQueueOrder({ ...order, metadata }, products).ready_for_packing,
  ).toBe(true)
})

test("a changed quantity invalidates readiness for that department", () => {
  const summary = summarizeQueueOrder(
    {
      ...order,
      metadata: readyMetadata(),
      items: [{ ...order.items[0], quantity: 2 }, order.items[1]],
    },
    products,
  )

  expect(summary.groups.map(({ ready }) => ready)).toEqual([false, true])
  expect(summary.ready_for_packing).toBe(false)
})

test("unclassified lines block packing", () => {
  const summary = summarizeQueueOrder(
    {
      ...order,
      metadata: readyMetadata(),
      items: [
        ...order.items,
        { id: "extra", product_id: null, title: "Extra", quantity: 1 },
      ],
    },
    products,
  )

  expect(summary.unassigned.map(({ title }) => title)).toEqual(["Extra"])
  expect(summary.ready_for_packing).toBe(false)
})

test("packing fingerprint changes when an order changes", () => {
  const original = summarizeQueueOrder(order, products)
  const changed = summarizeQueueOrder(
    {
      ...order,
      items: [{ ...order.items[0], quantity: 2 }, order.items[1]],
    },
    products,
  )
  expect(packingFingerprint(changed)).not.toBe(packingFingerprint(original))
  expect(
    packingFingerprint(
      summarizeQueueOrder(
        {
          ...order,
          items: [...order.items].reverse(),
        },
        products,
      ),
    ),
  ).toBe(packingFingerprint(original))
})
