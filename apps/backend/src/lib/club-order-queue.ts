export const departments = ["groceries", "kitchen"] as const
export type Department = (typeof departments)[number]

type QueueItem = {
  id: string
  title: string
  quantity: number
  product_id: string | null
}

export type QueueOrder = {
  id: string
  display_id: number
  created_at: string
  status: string
  metadata: Record<string, unknown> | null
  items: QueueItem[]
}

type ProductDepartment = {
  id: string
  metadata: Record<string, unknown> | null
}

export const queueOrderFields = [
  "id",
  "display_id",
  "created_at",
  "status",
  "metadata",
  "items.id",
  "items.title",
  "items.quantity",
  "items.product_id",
]

export function summarizeQueueOrder(
  order: QueueOrder,
  products: Map<string, ProductDepartment>,
) {
  const lines = order.items.filter((line) => line.quantity > 0)
  const departmentFor = (line: QueueItem) =>
    products.get(line.product_id ?? "")?.metadata?.department
  const groups = departments.map((department) => {
    const items = lines.filter((line) => departmentFor(line) === department)
    const fingerprint = JSON.stringify(
      items.map(({ id, quantity }) => [id, quantity]).sort(),
    )
    return {
      department,
      items,
      fingerprint,
      ready:
        items.length > 0 &&
        order.metadata?.[`club_queue_${department}`] === fingerprint,
    }
  })
  const unassigned = lines.filter(
    (line) =>
      !departments.some((department) => departmentFor(line) === department),
  )
  return {
    id: order.id,
    display_id: order.display_id,
    created_at: order.created_at,
    groups,
    unassigned,
    ready_for_packing:
      lines.length > 0 &&
      unassigned.length === 0 &&
      groups.every((group) => !group.items.length || group.ready),
  }
}

export function queueProductIds(orders: QueueOrder[]) {
  return [
    ...new Set(
      orders.flatMap((order) =>
        order.items.flatMap((item) =>
          item.product_id ? [item.product_id] : [],
        ),
      ),
    ),
  ]
}

export function packingFingerprint(
  order: ReturnType<typeof summarizeQueueOrder>,
) {
  return JSON.stringify(
    order.groups.map(({ department, fingerprint }) => [
      department,
      fingerprint,
    ]),
  )
}
