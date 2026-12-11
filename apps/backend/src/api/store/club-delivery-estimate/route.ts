import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { configuredRiderIds } from "../../admin/_middleware/club-staff-access"
import {
  chooseRider,
  clubDay,
  minute,
  operationalStatuses,
  simulatedTravelMinutes,
} from "../../../lib/club-dispatch"
import { CLUB_DELIVERY_MODULE } from "../../../modules/club-delivery"
import type { ClubDeliveryService } from "../../../modules/club-delivery/service"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const delivery = req.scope.resolve<ClubDeliveryService>(CLUB_DELIVERY_MODULE)
  const now = new Date()
  const travel = simulatedTravelMinutes(now)
  const ids = configuredRiderIds()
  const [shifts, active, waiting] = await Promise.all([
    ids.length
      ? delivery.listRiderShifts({ rider_id: ids, day: clubDay(now) })
      : [],
    delivery.listDeliveryJobs({ status: [...operationalStatuses] }),
    delivery.listDeliveryJobs({ status: "awaiting_rider" }, { take: 20 }),
  ])
  const busy = new Set(
    active.flatMap((job) => (job.rider_id ? [job.rider_id] : [])),
  )
  const nearest = chooseRider(shifts, busy, now, travel)
  const nextAvailable = active
    .flatMap((job) =>
      job.eta_at
        ? [Math.max(0, (job.eta_at.getTime() - now.getTime()) / minute)]
        : [],
    )
    .sort((left, right) => left - right)[0]
  const prep = 15
  const availability =
    nearest?.pickup_minutes ??
    (nextAvailable === undefined ? 50 : nextAvailable + 5)
  const minutes =
    Math.ceil(
      (Math.max(prep, availability) + travel + waiting.length * 8) / 5,
    ) * 5
  res.setHeader("Cache-Control", "private, no-store")
  res.json({ minutes, longer_than_target: minutes > 60, source: "synthetic" })
}
