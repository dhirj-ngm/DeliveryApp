import {
  chooseRider,
  clubDay,
  minute,
  shiftLimitMs,
  simulatedTravelMinutes,
  transition,
  unreachableDeadline,
  workedMs,
} from "../club-dispatch"

const now = new Date("2026-12-11T12:00:00Z")
const shift = (id, pickup, used = 0) => ({
  rider_id: id,
  pickup_minutes: pickup,
  started_at: now,
  worked_ms: used,
})

test("dispatch skips declined, busy, and nearly expired riders", () => {
  const shifts = [
    shift("busy", 1),
    shift("declined", 2),
    shift("expired", 3, shiftLimitMs - 10 * minute),
    shift("farther", 9),
    shift("eligible", 5),
  ]
  expect(
    chooseRider(shifts, new Set(["busy", "declined"]), now, 20)?.rider_id,
  ).toBe("eligible")
})

test("shift time carries over after a break and does not count offline time", () => {
  const past = { ...shift("rider", 5, 120 * minute), started_at: null }
  const resumed = { ...past, started_at: new Date(now.getTime() - 45 * minute) }
  expect(workedMs(past, now)).toBe(120 * minute)
  expect(workedMs(resumed, now)).toBe(165 * minute)
  expect(chooseRider([past], new Set(), now, 20)).toBeUndefined()
})

test("day boundaries follow club time and the route simulation models evening traffic", () => {
  expect(clubDay(new Date("2026-12-10T19:00:00Z"))).toBe("2026-12-11")
  expect(simulatedTravelMinutes(new Date("2026-12-11T08:00:00Z"))).toBe(20)
  expect(simulatedTravelMinutes(now)).toBe(35)
})

test("unreachable deadline is 75 minutes from ordering or five minutes after a late report", () => {
  const report = (minutes) => new Date(now.getTime() + minutes * minute)
  expect(unreachableDeadline(now, report(65))).toEqual(report(75))
  expect(unreachableDeadline(now, report(80))).toEqual(report(85))
})

test("a returned delivery stays open for the desk", () => {
  expect(transition.report_unreachable.to).toBe("unreachable")
  expect(transition.return_to_club.to).toBe("returning")
  expect(transition.confirm_return.to).toBe("returned")
  expect(transition.requeue_return.to).toBe("awaiting_rider")
})
