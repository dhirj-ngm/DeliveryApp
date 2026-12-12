import type {
  ILockingModule,
  IPaymentModuleService,
  MedusaContainer,
} from "@medusajs/framework/types"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import {
  createStep,
  createWorkflow,
  StepResponse,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import {
  capturePaymentWorkflow,
  createOrderFulfillmentWorkflow,
  createOrderShipmentWorkflow,
  markOrderFulfillmentAsDeliveredWorkflow,
} from "@medusajs/medusa/core-flows"
import {
  cashProvider,
  clubDay,
  deskActions,
  minute,
  riderActions,
  shiftLimitMs,
  simulatedTravelMinutes,
  transition,
  unreachableDeadline,
  workedMs,
} from "../../lib/club-dispatch"
import {
  loadDeliveryOrder,
  packingIsCurrent,
} from "../../lib/club-delivery-order"
import { CLUB_DELIVERY_MODULE } from "../../modules/club-delivery"
import type { ClubDeliveryService } from "../../modules/club-delivery/service"

type Action =
  | (typeof riderActions)[number]
  | (typeof deskActions)[number]
  | "start_shift"
  | "end_shift"
type OperateDeliveryInput = {
  action: Action
  actor_id: string
  role: "rider" | "dispatch" | "manager"
  job_id?: string
  pickup_minutes?: number
}

const conflict = (message: string): never => {
  throw new MedusaError(MedusaError.Types.CONFLICT, message)
}

async function operateShift(
  delivery: ClubDeliveryService,
  input: OperateDeliveryInput,
  now: Date,
) {
  const day = clubDay(now)
  const key = {
    rider_day: `${input.actor_id}:${day}`,
    rider_id: input.actor_id,
    day,
  }
  const [shift] = await delivery.listRiderShifts({ rider_day: key.rider_day })
  if (input.action === "end_shift") {
    if (!shift?.started_at) return shift ?? null
    const assigned = await delivery.listDeliveryJobs(
      {
        rider_id: input.actor_id,
        status: ["picked_up", "unreachable", "returning"],
      },
      { take: 1 },
    )
    if (assigned.length)
      conflict(
        "Hand off the bags before ending your shift. Contact dispatch if you need help.",
      )
    return delivery.updateRiderShifts({
      id: shift.id,
      started_at: null,
      worked_ms: Math.min(shiftLimitMs, workedMs(shift, now)),
    })
  }

  if (shift && workedMs(shift, now) >= shiftLimitMs)
    conflict("You have reached today's eight-hour shift limit.")
  if (shift?.started_at) return shift
  const change = { started_at: now, pickup_minutes: input.pickup_minutes ?? 5 }
  return shift
    ? delivery.updateRiderShifts({ id: shift.id, ...change })
    : delivery.createRiderShifts({ ...key, ...change })
}

async function advanceJob(
  container: MedusaContainer,
  delivery: ClubDeliveryService,
  input: OperateDeliveryInput,
  now: Date,
) {
  const action = input.action
  if (action === "start_shift" || action === "end_shift")
    return operateShift(delivery, input, now)
  const rule = transition[action]
  const [record] = await delivery.listDeliveryJobs({ id: input.job_id ?? "" })
  const job =
    record && (input.role !== "rider" || record.rider_id === input.actor_id)
      ? record
      : undefined
  if (!job) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      "Delivery job not found.",
    )
  }

  const locking = container.resolve<ILockingModule>(Modules.LOCKING)
  return locking.execute(`club-order-queue:${job.order_id}`, async () => {
    if (job.status === rule.to && rule.from !== rule.to) return job
    if (job.status !== rule.from)
      conflict("This action is no longer available.")
    if (
      action === "retry_delivery" &&
      job.issue_deadline_at &&
      job.issue_deadline_at <= now
    ) {
      conflict(
        "The response window expired. Direct the rider to return to the club.",
      )
    }
    if (
      job.status === "offered" &&
      (!job.offer_expires_at || job.offer_expires_at <= now)
    ) {
      conflict("This offer expired. Refresh to see your next offer.")
    }
    const latestEstimate = Array.isArray(job.timeline?.events)
      ? [...job.timeline.events]
          .reverse()
          .find((entry) => entry && typeof entry.travel_minutes === "number")
      : undefined
    const travelMinutes =
      latestEstimate?.travel_source === "osm_osrm"
        ? Number(latestEstimate.travel_minutes)
        : simulatedTravelMinutes(now)

    if (
      input.role === "rider" &&
      ["accept", "pickup", "collect_cash", "deliver"].includes(action)
    ) {
      const [shift] = await delivery.listRiderShifts({
        rider_day: `${input.actor_id}:${clubDay(now)}`,
      })
      const travel =
        action === "accept" || action === "pickup"
          ? (travelMinutes +
              (action === "accept" ? (shift?.pickup_minutes ?? 0) : 0)) *
            minute
          : 0
      if (
        !shift?.started_at ||
        workedMs(shift, now) >= shiftLimitMs ||
        workedMs(shift, now) + travel > shiftLimitMs
      ) {
        conflict(
          "Your remaining shift time cannot cover this action. Contact dispatch.",
        )
      }
    }

    const order = await loadDeliveryOrder(container, job.order_id)
    if (!order) {
      throw new MedusaError(MedusaError.Types.NOT_FOUND, "Order not found.")
    }
    if (
      order.canceled_at &&
      action !== "return_to_club" &&
      action !== "confirm_return"
    ) {
      conflict("This order was canceled. Contact dispatch.")
    }
    if (
      (action === "accept" || action === "pickup") &&
      !(await packingIsCurrent(container, order, job.packed_fingerprint))
    ) {
      conflict("The order changed and needs a new packing confirmation.")
    }

    const cash = order.payment_collections
      ?.flatMap((collection) => collection?.payments ?? [])
      .find((payment) => payment?.provider_id === cashProvider)
    const fulfillment = order.fulfillments?.find(
      (entry) =>
        entry?.metadata?.club_delivery_job_id === job.id && !entry.canceled_at,
    )
    if (action === "pickup") {
      const items =
        order.items?.flatMap((item) =>
          item && item.quantity > 0
            ? [{ id: item.id, quantity: item.quantity }]
            : [],
        ) ?? []
      const shipment =
        fulfillment ??
        (
          await createOrderFulfillmentWorkflow(container).run({
            input: {
              order_id: order.id,
              items,
              metadata: { club_delivery_job_id: job.id },
            },
          })
        ).result
      if (!shipment.shipped_at) {
        await createOrderShipmentWorkflow(container).run({
          input: {
            order_id: order.id,
            fulfillment_id: shipment.id,
            items,
            no_notification: true,
          },
        })
      }
    }
    if (action === "collect_cash") {
      if (!cash) return conflict("This order has already been paid online.")
      if (job.cash_collected_at) return job
      const payments = container.resolve<IPaymentModuleService>(Modules.PAYMENT)
      const current = await payments.retrievePayment(cash.id, {
        relations: ["captures"],
      })
      const captured =
        current.captures?.reduce(
          (sum, capture) => sum + Number(capture.amount),
          0,
        ) ?? 0
      if (captured && captured !== Number(order.total)) {
        conflict(
          "The recorded cash amount differs from this order. Contact dispatch.",
        )
      }
      if (!captured && !current.captured_at) {
        await capturePaymentWorkflow(container).run({
          input: {
            payment_id: cash.id,
            amount: order.total,
            captured_by: input.actor_id,
          },
        })
      }
    }
    if (action === "deliver") {
      if (cash && !job.cash_collected_at)
        conflict("Confirm cash collection before marking the order delivered.")
      if (!fulfillment) return conflict("Confirm pickup before delivery.")
      if (!fulfillment.delivered_at) {
        await markOrderFulfillmentAsDeliveredWorkflow(container).run({
          input: {
            orderId: order.id,
            fulfillmentId: fulfillment.id,
            no_notification: true,
          },
        })
      }
    }

    const prior = Array.isArray(job.timeline?.events) ? job.timeline.events : []
    const skipped = Array.isArray(job.skipped_riders?.ids)
      ? job.skipped_riders.ids
      : []
    const requeue =
      action === "decline" ||
      action === "requeue_return" ||
      action === "reoffer"
    const newTripEstimate = action === "pickup" || action === "retry_delivery"
    return delivery.updateDeliveryJobs({
      id: job.id,
      status: rule.to,
      timeline: {
        events: [
          ...prior,
          {
            action,
            at: now.toISOString(),
            ...(newTripEstimate
              ? {
                  travel_minutes: travelMinutes,
                  travel_source:
                    latestEstimate?.travel_source === "osm_osrm"
                      ? "osm_osrm"
                      : "synthetic",
                }
              : {}),
          },
        ],
      },
      ...(requeue
        ? {
            rider_id: null,
            offer_expires_at: null,
            eta_at: null,
            skipped_riders: {
              ids: action === "decline" ? [...skipped, input.actor_id] : [],
            },
          }
        : {}),
      ...(action === "collect_cash" ? { cash_collected_at: now } : {}),
      ...(action === "report_unreachable"
        ? {
            issue_deadline_at: unreachableDeadline(
              new Date(order.created_at),
              now,
            ),
          }
        : {}),
      ...(newTripEstimate
        ? {
            issue_deadline_at: null,
            eta_at: new Date(now.getTime() + travelMinutes * minute),
          }
        : {}),
    })
  })
}

const operateDelivery = createStep(
  "operate-delivery",
  async (input: OperateDeliveryInput, { container }) => {
    const locking = container.resolve<ILockingModule>(Modules.LOCKING)
    const delivery =
      container.resolve<ClubDeliveryService>(CLUB_DELIVERY_MODULE)
    const result = await locking.execute("club-dispatch", () =>
      advanceJob(container, delivery, input, new Date()),
    )
    return new StepResponse(result)
  },
)

export const operateDeliveryWorkflow = createWorkflow(
  "operate-delivery",
  (input: OperateDeliveryInput) => new WorkflowResponse(operateDelivery(input)),
)
