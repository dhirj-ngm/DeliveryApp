export const deliveryStatuses = [
  "awaiting_rider",
  "offered",
  "accepted",
  "picked_up",
  "unreachable",
  "returning",
  "returned",
  "delivered",
] as const

export const riderActions = [
  "accept",
  "decline",
  "pickup",
  "collect_cash",
  "deliver",
  "report_unreachable",
  "confirm_return",
] as const
export const deskActions = [
  "retry_delivery",
  "return_to_club",
  "requeue_return",
  "reoffer",
] as const
export type DeliveryStatus = (typeof deliveryStatuses)[number]
export const shiftLimitMs = 8 * 60 * 60 * 1000
export const minute = 60_000
const clubOffset = 330 * minute
export const clubDay = (now: Date) =>
  new Date(now.getTime() + clubOffset).toISOString().slice(0, 10)

export function workedMs(
  shift: { started_at: Date | null; worked_ms: number },
  now: Date,
) {
  return (
    shift.worked_ms +
    (shift.started_at
      ? Math.max(0, now.getTime() - shift.started_at.getTime())
      : 0)
  )
}

export function unreachableDeadline(orderCreatedAt: Date, reportedAt: Date) {
  const cutoff = orderCreatedAt.getTime() + 75 * minute
  return new Date(
    reportedAt.getTime() < cutoff ? cutoff : reportedAt.getTime() + 5 * minute,
  )
}

export const operationalStatuses = [
  "offered",
  "accepted",
  "picked_up",
  "unreachable",
  "returning",
] as const

export function chooseRider<
  T extends {
    rider_id: string
    pickup_minutes: number
    started_at: Date | null
    worked_ms: number
  },
>(shifts: T[], unavailable: Set<string>, now: Date, travelMinutes: number) {
  return shifts
    .filter(
      (shift) =>
        shift.started_at &&
        !unavailable.has(shift.rider_id) &&
        workedMs(shift, now) +
          (shift.pickup_minutes + travelMinutes) * minute <=
          shiftLimitMs,
    )
    .sort(
      (left, right) =>
        left.pickup_minutes - right.pickup_minutes ||
        left.rider_id.localeCompare(right.rider_id),
    )[0]
}

export const transition = {
  accept: { from: "offered", to: "accepted" },
  decline: { from: "offered", to: "awaiting_rider" },
  pickup: { from: "accepted", to: "picked_up" },
  collect_cash: { from: "picked_up", to: "picked_up" },
  deliver: { from: "picked_up", to: "delivered" },
  report_unreachable: { from: "picked_up", to: "unreachable" },
  confirm_return: { from: "returning", to: "returned" },
  retry_delivery: { from: "unreachable", to: "picked_up" },
  return_to_club: { from: "unreachable", to: "returning" },
  requeue_return: { from: "returned", to: "awaiting_rider" },
  reoffer: { from: "awaiting_rider", to: "awaiting_rider" },
} as const satisfies Record<
  string,
  { from: DeliveryStatus; to: DeliveryStatus }
>

export function simulatedTravelMinutes(now: Date) {
  const hour = new Date(now.getTime() + clubOffset).getUTCHours()
  return hour >= 17 && hour < 21 ? 35 : 20
}

export const cashProvider = "pp_club-cash_default"
