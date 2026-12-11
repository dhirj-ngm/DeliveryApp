import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { CLUB_DELIVERY_MODULE } from "../../../../modules/club-delivery"
import type { ClubDeliveryService } from "../../../../modules/club-delivery/service"

export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const {
    data: [order],
  } = await query.graph({
    entity: "order",
    fields: ["id", "status"],
    filters: { id: req.params.id, customer_id: req.auth_context.actor_id },
  })
  if (!order) {
    res.status(404).json({ message: "Order not found." })
    return
  }

  const delivery = req.scope.resolve<ClubDeliveryService>(CLUB_DELIVERY_MODULE)
  const [job] = await delivery.listDeliveryJobs({ order_id: order.id })
  res.setHeader("Cache-Control", "private, no-store")
  res.json({
    status:
      order.status === "canceled" ? "canceled" : (job?.status ?? "preparing"),
    eta_at: job?.eta_at ?? null,
    timeline: job?.timeline?.events ?? [],
  })
}
