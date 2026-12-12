import {
  isInDeliveryArea,
  loadClubLocality,
  position,
  roadTravelMinutes,
} from "../../../lib/club-locality"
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
  const locality = loadClubLocality()
  const { lat, lon } = req.query
  let roadMinutes: number | undefined
  if (lat !== undefined || lon !== undefined) {
    const point = position.safeParse(
      [lon, lat].map((value) =>
        typeof value === "string" && value.trim() ? Number(value) : NaN,
      ),
    )
    if (!point.success) {
      res
        .status(400)
        .json({ message: "Provide a valid latitude and longitude." })
      return
    }
    if (!locality) {
      res
        .status(503)
        .json({ message: "The delivery boundary has not been configured." })
      return
    }
    if (!isInDeliveryArea(point.data, locality.boundary)) {
      res.status(422).json({
        eligible: false,
        message: "This pin is outside the delivery area.",
      })
      return
    }
    roadMinutes = await roadTravelMinutes(locality.pickup, point.data)
  }
  const travel = roadMinutes ?? simulatedTravelMinutes(now)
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
  res.json({
    minutes,
    locality_configured: Boolean(locality),
    longer_than_target: minutes > 60,
    source: roadMinutes === undefined ? "synthetic" : "osm_osrm",
  })
}
