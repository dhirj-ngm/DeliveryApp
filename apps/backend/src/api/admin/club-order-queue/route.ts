import type { AuthenticatedMedusaRequest } from "@medusajs/framework/http"
import { demoOrderScope } from "../../../modules/club-demo/order-scope"
import { CLUB_DELIVERY_MODULE } from "../../../modules/club-delivery"
import type { ClubDeliveryService } from "../../../modules/club-delivery/service"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { getClubStaffRole } from "../_middleware/club-staff-access"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import {
  packingFingerprint,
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
  const scopedOrder = await demoOrderScope(
    req.scope,
    (req as Partial<AuthenticatedMedusaRequest>).auth_context?.actor_id,
  )
  if (scopedOrder === null) {
    res.json({ staff_role: getClubStaffRole(req), orders: [], has_more: false })
    return
  }
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data, metadata } = await query.graph({
    entity: "order",
    fields: queueOrderFields,
    filters: {
      status: "pending",
      is_draft_order: false,
      ...(scopedOrder ? { id: scopedOrder } : {}),
    },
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
  const delivery = req.scope.resolve<ClubDeliveryService>(CLUB_DELIVERY_MODULE)
  const jobs = orders.length
    ? await delivery.listDeliveryJobs({ order_id: orders.map(({ id }) => id) })
    : []
  const byOrder = new Map(jobs.map((job) => [job.order_id, job]))
  res.json({
    staff_role: getClubStaffRole(req),
    orders: orders.map((order) => {
      const summary = summarizeQueueOrder(order, byProduct)
      const job = byOrder.get(order.id)
      return {
        ...summary,
        delivery_status: job?.status,
        packed:
          summary.ready_for_packing &&
          job?.packed_fingerprint === packingFingerprint(summary),
      }
    }),
    has_more: (metadata?.count ?? orders.length + offset) > offset + limit,
  })
}
