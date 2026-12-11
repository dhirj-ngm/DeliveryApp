import type { ILockingModule } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  MedusaError,
  Modules,
} from "@medusajs/framework/utils"
import {
  createStep,
  createWorkflow,
  StepResponse,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import {
  packingFingerprint,
  queueOrderFields,
  queueProductIds,
  summarizeQueueOrder,
  type QueueOrder,
} from "../../lib/club-order-queue"
import { CLUB_DELIVERY_MODULE } from "../../modules/club-delivery"
import type { ClubDeliveryService } from "../../modules/club-delivery/service"

type ConfirmPackingInput = {
  order_id: string
  user_id: string
  fingerprint: string
}

const confirmPacking = createStep(
  "confirm-packing",
  async (input: ConfirmPackingInput, { container }) => {
    const locking = container.resolve<ILockingModule>(Modules.LOCKING)
    const job = await locking.execute(
      `club-order-queue:${input.order_id}`,
      async () => {
        const query = container.resolve(ContainerRegistrationKeys.QUERY)
        const {
          data: [record],
        } = await query.graph({
          entity: "order",
          fields: [...queueOrderFields, "is_draft_order"],
          filters: { id: input.order_id },
        })
        if (!record) {
          throw new MedusaError(MedusaError.Types.NOT_FOUND, "Order not found.")
        }
        const order = record as unknown as QueueOrder
        if (order.status !== "pending" || record.is_draft_order) {
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "This order is outside the packing queue.",
          )
        }

        const ids = queueProductIds([order])
        const { data: products } = ids.length
          ? await query.graph({
              entity: "product",
              fields: ["id", "metadata"],
              filters: { id: ids },
            })
          : { data: [] }
        const summary = summarizeQueueOrder(
          order,
          new Map(products.map((product) => [product.id, product])),
        )
        if (!summary.ready_for_packing) {
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "Wait for all departments to confirm readiness.",
          )
        }
        const fingerprint = packingFingerprint(summary)
        if (input.fingerprint !== fingerprint) {
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "Order items changed. Refresh and check the bags before confirming.",
          )
        }

        const delivery =
          container.resolve<ClubDeliveryService>(CLUB_DELIVERY_MODULE)
        const [existing] = await delivery.listDeliveryJobs({
          order_id: order.id,
        })
        if (existing?.packed_fingerprint === fingerprint) return existing

        if (existing && existing.status !== "awaiting_rider") {
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "Dispatch must release the current delivery job before repacking.",
          )
        }

        const now = new Date()
        const events = Array.isArray(existing?.timeline?.events)
          ? existing.timeline.events
          : []
        if (events.some((entry) => entry?.action === "pickup")) {
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "Dispatch must resolve changes to an order the rider already collected.",
          )
        }
        const packed = {
          packed_fingerprint: fingerprint,
          packed_at: now,
          timeline: {
            events: [...events, { action: "packed", at: now.toISOString() }],
          },
          packed_by: input.user_id,
        }
        return existing
          ? delivery.updateDeliveryJobs({ id: existing.id, ...packed })
          : delivery.createDeliveryJobs({ order_id: order.id, ...packed })
      },
    )
    return new StepResponse(job)
  },
)

export const confirmPackingWorkflow = createWorkflow(
  "confirm-packing",
  (input: ConfirmPackingInput) => new WorkflowResponse(confirmPacking(input)),
)
