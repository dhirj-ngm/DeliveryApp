import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { getClubStaffRole } from "../_middleware/club-staff-access"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import {
  queueOrderFields,
  queueProductIds,
  summarizeQueueOrder,
  type QueueOrder,
} from "../../../lib/club-order-queue"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const offset = Number(req.query.offset ?? 0)
  if (!Number.isSafeInteger(offset) || offset < 0) {
    res.status(400).json({ message: "Offset must be a non-negative integer." })
    return
  }

  const limit = 20
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data, metadata } = await query.graph({
    entity: "order",
    fields: queueOrderFields,
    filters: { status: "pending", is_draft_order: false },
    pagination: {
      skip: offset,
      take: limit,
      order: { created_at: "DESC", id: "DESC" },
    },
  })
  const orders = data as unknown as QueueOrder[]
  const ids = queueProductIds(orders)
  const { data: products } = ids.length
    ? await query.graph({
        entity: "product",
        fields: ["id", "metadata"],
        filters: { id: ids },
      })
    : { data: [] }
  const byProduct = new Map(products.map((product) => [product.id, product]))
  res.json({
    staff_role: getClubStaffRole(req),
    orders: orders.map((order) => summarizeQueueOrder(order, byProduct)),
    has_more: (metadata?.count ?? orders.length + offset) > offset + limit,
  })
}
