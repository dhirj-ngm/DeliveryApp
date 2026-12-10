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
import { updateOrderWorkflow } from "@medusajs/medusa/core-flows"
import {
  queueOrderFields,
  queueProductIds,
  summarizeQueueOrder,
  type Department,
  type QueueOrder,
} from "../../lib/club-order-queue"

type MarkReadyInput = {
  order_id: string
  user_id: string
  department: Department
  fingerprint: string
}

const markDepartmentReady = createStep(
  "mark-department-ready",
  async (input: MarkReadyInput, { container }) => {
    const locking = container.resolve<ILockingModule>(Modules.LOCKING)
    const summary = await locking.execute(
      `club-order-queue:${input.order_id}`,
      async () => {
        const query = container.resolve(ContainerRegistrationKeys.QUERY)
        const {
          data: [record],
        } = await query.graph({
          entity: "order",
          fields: queueOrderFields,
          filters: { id: input.order_id },
        })
        if (!record) {
          throw new MedusaError(MedusaError.Types.NOT_FOUND, "Order not found.")
        }
        const order = record as unknown as QueueOrder
        if (order.status !== "pending") {
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "This order is no longer in the preparation queue.",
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
        const byProduct = new Map(
          products.map((product) => [product.id, product]),
        )
        const current = summarizeQueueOrder(order, byProduct)
        const group = current.groups.find(
          ({ department }) => department === input.department,
        )
        if (!group?.items.length || group.fingerprint !== input.fingerprint) {
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "Order items changed. Refresh the queue before marking them ready.",
          )
        }
        if (group.ready) return current

        const metadata = {
          ...order.metadata,
          [`club_queue_${input.department}`]: group.fingerprint,
        }
        await updateOrderWorkflow(container).run({
          input: { id: order.id, user_id: input.user_id, metadata },
        })
        return summarizeQueueOrder({ ...order, metadata }, byProduct)
      },
    )
    return new StepResponse(summary)
  },
)

export const markDepartmentReadyWorkflow = createWorkflow(
  "mark-department-ready",
  (input: MarkReadyInput) => new WorkflowResponse(markDepartmentReady(input)),
)
