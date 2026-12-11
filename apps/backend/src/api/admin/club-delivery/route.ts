import { demoOrderScope } from "../../../modules/club-demo/order-scope"
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { getClubStaffRole } from "../_middleware/club-staff-access"
import {
  cashProvider,
  clubDay,
  deskActions,
  operationalStatuses,
  riderActions,
  shiftLimitMs,
  workedMs,
} from "../../../lib/club-dispatch"
import { loadDeliveryOrder } from "../../../lib/club-delivery-order"
import { CLUB_DELIVERY_MODULE } from "../../../modules/club-delivery"
import type { ClubDeliveryService } from "../../../modules/club-delivery/service"
import { operateDeliveryWorkflow } from "../../../workflows/club-operations/operate-delivery"
import type { DeliveryActionBody } from "./validators"

export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const role = getClubStaffRole(req)
  if (role !== "rider" && role !== "dispatch" && role !== "manager") {
    res.status(403).json({ message: "Delivery desk access is required." })
    return
  }

  const delivery = req.scope.resolve<ClubDeliveryService>(CLUB_DELIVERY_MODULE)
  const now = new Date()
  const riderId = req.auth_context.actor_id
  const scopedOrder = await demoOrderScope(req.scope, riderId)
  const orderFilter = scopedOrder ? { order_id: scopedOrder } : {}
  const jobs =
    scopedOrder === null
      ? []
      : await delivery.listDeliveryJobs(
          role === "rider"
            ? {
                ...orderFilter,
                rider_id: riderId,
                status: [...operationalStatuses],
              }
            : {
                ...orderFilter,
                status: [...operationalStatuses, "awaiting_rider", "returned"],
              },
          { take: 30, order: { packed_at: "ASC" } },
        )
  const history =
    role === "rider" && scopedOrder !== null
      ? await delivery.listDeliveryJobs(
          {
            rider_id: riderId,
            status: ["delivered", "returned"],
          },
          { take: 5, order: { updated_at: "DESC" } },
        )
      : []
  const [shift] =
    role === "rider"
      ? await delivery.listRiderShifts({
          rider_day: `${riderId}:${clubDay(now)}`,
        })
      : []
  const used = shift ? workedMs(shift, now) : 0
  const mapped = await Promise.all(
    [...jobs, ...history].map(async (job) => {
      const order = await loadDeliveryOrder(req.scope, job.order_id)
      const cash = order?.payment_collections?.some((collection) =>
        collection?.payments?.some(
          (payment) => payment?.provider_id === cashProvider,
        ),
      )
      const address =
        job.rider_id &&
        !["offered", "returned", "delivered"].includes(job.status)
          ? order?.shipping_address
          : null
      return {
        id: job.id,
        display_id: order?.display_id,
        status: job.status,
        eta_at: job.eta_at,
        offer_expires_at: job.offer_expires_at,
        issue_deadline_at: job.issue_deadline_at,
        cash_due:
          cash && !job.cash_collected_at && job.status !== "returned"
            ? order?.total
            : null,
        address,
        currency_code: order?.currency_code,
        timeline: job.timeline?.events ?? [],
        exhausted_offers:
          Array.isArray(job.skipped_riders?.ids) &&
          job.skipped_riders.ids.length > 0,
      }
    }),
  )
  res.json({
    role,
    jobs: mapped,
    shift:
      role === "rider"
        ? {
            online: Boolean(shift?.started_at && used < shiftLimitMs),
            remaining_ms: Math.max(0, shiftLimitMs - used),
          }
        : null,
  })
}

export async function POST(
  req: AuthenticatedMedusaRequest<DeliveryActionBody>,
  res: MedusaResponse,
) {
  const role = getClubStaffRole(req)
  const { action } = req.validatedBody
  const riderAllowed =
    role === "rider" &&
    ([...riderActions, "start_shift", "end_shift"] as string[]).includes(action)
  const deskAllowed =
    (role === "dispatch" || role === "manager") &&
    (deskActions as readonly string[]).includes(action)
  if (!riderAllowed && !deskAllowed) {
    res
      .status(403)
      .json({ message: "This delivery action is outside your role." })
    return
  }

  if ("job_id" in req.validatedBody) {
    const scopedOrder = await demoOrderScope(
      req.scope,
      req.auth_context.actor_id,
    )
    if (scopedOrder !== undefined) {
      const service =
        req.scope.resolve<ClubDeliveryService>(CLUB_DELIVERY_MODULE)
      const [job] = scopedOrder
        ? await service.listDeliveryJobs({
            id: req.validatedBody.job_id,
            order_id: scopedOrder,
          })
        : []
      if (!job) {
        res.status(404).json({ message: "Delivery job not found." })
        return
      }
    }
  }

  await operateDeliveryWorkflow(req.scope).run({
    input: { ...req.validatedBody, actor_id: req.auth_context.actor_id, role },
  })
  res.json({ updated: true })
}
