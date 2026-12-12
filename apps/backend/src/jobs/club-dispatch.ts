import { orderRoadTravelMinutes } from "../lib/club-locality"
import { CLUB_DEMO_MODULE } from "../modules/club-demo"
import type { ClubDemoService } from "../modules/club-demo/service"
import { loadDemoRuntime } from "../modules/club-demo/runtime-config"
import type { ILockingModule, MedusaContainer } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"
import { configuredRiderIds } from "../api/admin/_middleware/club-staff-access"
import {
  chooseRider,
  clubDay,
  minute,
  operationalStatuses,
  shiftLimitMs,
  simulatedTravelMinutes,
  workedMs,
} from "../lib/club-dispatch"
import { loadDeliveryOrder, packingIsCurrent } from "../lib/club-delivery-order"
import { CLUB_DELIVERY_MODULE } from "../modules/club-delivery"
import type { ClubDeliveryService } from "../modules/club-delivery/service"

const positiveInt = (value: string | undefined, fallback: number) => {
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? number : fallback
}

export default async function runClubDispatch(container: MedusaContainer) {
  const locking = container.resolve<ILockingModule>(Modules.LOCKING)
  const delivery = container.resolve<ClubDeliveryService>(CLUB_DELIVERY_MODULE)
  await locking.execute("club-dispatch", async () => {
    const now = new Date()
    const travel = simulatedTravelMinutes(now)
    const riderIds = configuredRiderIds()
    const shifts = riderIds.length
      ? await delivery.listRiderShifts({
          day: clubDay(now),
          rider_id: riderIds,
        })
      : []
    const byRider = new Map(shifts.map((shift) => [shift.rider_id, shift]))
    const active = await delivery.listDeliveryJobs({
      status: [...operationalStatuses],
    })
    const busy = new Set(
      active.flatMap((job) => (job.rider_id ? [job.rider_id] : [])),
    )
    const capacity = positiveInt(process.env.CLUB_RIDER_CAP, 2)
    const surge = positiveInt(process.env.CLUB_RIDER_SURGE_CAP, capacity + 1)
    const cap = travel >= 35 ? Math.max(capacity, surge) : capacity

    for (const job of active) {
      const rider = job.rider_id ? byRider.get(job.rider_id) : undefined
      const shiftEnded =
        !rider?.started_at || workedMs(rider, now) >= shiftLimitMs
      const offered = job.status === "offered"
      const beforePickup = offered || job.status === "accepted"
      const order = beforePickup
        ? await loadDeliveryOrder(container, job.order_id)
        : undefined
      const changed =
        beforePickup &&
        (!order ||
          !(await packingIsCurrent(container, order, job.packed_fingerprint)))
      const expired =
        offered && (!job.offer_expires_at || job.offer_expires_at <= now)
      const issueExpired =
        job.status === "unreachable" &&
        job.issue_deadline_at &&
        job.issue_deadline_at <= now
      const tripWillOverrun = Boolean(
        rider &&
        job.eta_at &&
        workedMs(rider, now) +
          Math.max(0, job.eta_at.getTime() - now.getTime()) >
          shiftLimitMs,
      )
      const mustReturn =
        (job.status === "picked_up" || job.status === "unreachable") &&
        (shiftEnded || issueExpired || tripWillOverrun)
      const events = Array.isArray(job.timeline?.events)
        ? job.timeline.events
        : []
      if (
        beforePickup &&
        (shiftEnded || expired || changed || tripWillOverrun)
      ) {
        const skipped = Array.isArray(job.skipped_riders?.ids)
          ? job.skipped_riders.ids
          : []
        await delivery.updateDeliveryJobs({
          id: job.id,
          status: "awaiting_rider",
          rider_id: null,
          offer_expires_at: null,
          eta_at: null,
          skipped_riders: {
            ids: expired && job.rider_id ? [...skipped, job.rider_id] : skipped,
          },
          timeline: {
            events: [
              ...events,
              {
                action: changed
                  ? "packing_changed"
                  : expired
                    ? "offer_expired"
                    : "shift_ended",
                at: now.toISOString(),
              },
            ],
          },
        })
        if (job.rider_id) busy.delete(job.rider_id)
      } else if (mustReturn) {
        await delivery.updateDeliveryJobs({
          id: job.id,
          status: "returning",
          eta_at: null,
          timeline: {
            events: [
              ...events,
              { action: "return_to_club", at: now.toISOString() },
            ],
          },
        })
      } else if ((beforePickup || job.status === "picked_up") && job.eta_at) {
        const lastEstimate = [...events]
          .reverse()
          .find(
            (entry) =>
              entry &&
              typeof entry === "object" &&
              typeof entry.travel_minutes === "number",
          )
        if (
          lastEstimate &&
          lastEstimate.travel_source !== "osm_osrm" &&
          lastEstimate.travel_minutes !== travel
        ) {
          const eta = Math.max(
            now.getTime(),
            job.eta_at.getTime() +
              (travel - lastEstimate.travel_minutes) * minute,
          )
          await delivery.updateDeliveryJobs({
            id: job.id,
            eta_at: new Date(eta),
            timeline: {
              events: [
                ...events,
                {
                  action: "eta_updated",
                  at: now.toISOString(),
                  travel_minutes: travel,
                },
              ],
            },
          })
        }
      }
    }

    if (busy.size >= cap) return
    const waiting = await delivery.listDeliveryJobs(
      { status: "awaiting_rider" },
      {
        take: 50,
        order: { packed_at: "ASC" },
      },
    )
    const groups = loadDemoRuntime()?.groups ?? []
    const demoRuns = groups.length
      ? await container
          .resolve<ClubDemoService>(CLUB_DEMO_MODULE)
          .listDemoRuns({
            order_id: waiting.map(({ order_id }) => order_id),
          })
      : []
    const groupByOrder = new Map(
      demoRuns.map(({ order_id, group_key }) => [
        order_id,
        groups.find(({ key }) => key === group_key),
      ]),
    )
    const reservedRiders = new Set(groups.map(({ actors }) => actors.rider.id))
    for (const job of waiting) {
      if (busy.size >= cap) break
      await locking.execute(`club-order-queue:${job.order_id}`, async () => {
        const [current] = await delivery.listDeliveryJobs({ id: job.id })
        if (current?.status !== "awaiting_rider") return
        const order = await loadDeliveryOrder(container, current.order_id)
        if (
          !order ||
          !(await packingIsCurrent(
            container,
            order,
            current.packed_fingerprint,
          ))
        )
          return
        const skipped = Array.isArray(current.skipped_riders?.ids)
          ? current.skipped_riders.ids
          : []
        const roadMinutes = await orderRoadTravelMinutes(order.metadata)
        const tripMinutes = roadMinutes ?? travel
        const rider = chooseRider(
          shifts.filter(({ rider_id }) => {
            const group = groupByOrder.get(current.order_id)
            return group
              ? group.actors.rider.id === rider_id
              : !reservedRiders.has(rider_id)
          }),
          new Set([...busy, ...skipped]),
          now,
          tripMinutes,
        )
        if (!rider) return

        const events = Array.isArray(current.timeline?.events)
          ? current.timeline.events
          : []
        await delivery.updateDeliveryJobs({
          id: current.id,
          status: "offered",
          rider_id: rider.rider_id,
          offer_expires_at: new Date(now.getTime() + 2 * minute),
          eta_at: new Date(
            now.getTime() + (rider.pickup_minutes + tripMinutes) * minute,
          ),
          timeline: {
            events: [
              ...events,
              {
                action: "offered",
                at: now.toISOString(),
                travel_minutes: tripMinutes,
                travel_source:
                  roadMinutes === undefined ? "synthetic" : "osm_osrm",
              },
            ],
          },
        })
        busy.add(rider.rider_id)
      })
    }
  })
}

export const config = {
  name: "club-dispatch",
  schedule: "*/15 * * * * *",
}
