import { isInDeliveryArea, roadTravelMinutes } from "../club-locality"

const outer = [
  [0, 0],
  [4, 0],
  [4, 4],
  [0, 4],
  [0, 0],
]
const hole = [
  [1, 1],
  [2, 1],
  [2, 2],
  [1, 2],
  [1, 1],
]

test("checks each service polygon, includes its outer edge, and excludes holes", () => {
  const area = {
    type: "MultiPolygon",
    coordinates: [
      [outer, hole],
      [
        [
          [8, 8],
          [9, 8],
          [9, 9],
          [8, 9],
          [8, 8],
        ],
      ],
    ],
  }
  expect(isInDeliveryArea([3, 3], area)).toBe(true)
  expect(isInDeliveryArea([0, 3], area)).toBe(true)
  expect(isInDeliveryArea([1.5, 1.5], area)).toBe(false)
  expect(isInDeliveryArea([5, 5], area)).toBe(false)
  expect(isInDeliveryArea([8.5, 8.5], area)).toBe(true)
})

test("converts OSRM seconds and falls back when the router fails", async () => {
  const prior = process.env.CLUB_OSRM_ORIGIN
  process.env.CLUB_OSRM_ORIGIN = "http://localhost:5000"
  const fetch = jest
    .spyOn(global, "fetch")
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ code: "Ok", routes: [{ duration: 301 }] }),
    })
    .mockRejectedValueOnce(new Error("timeout"))
  try {
    await expect(roadTravelMinutes([80, 26], [81, 27])).resolves.toBe(6)
    expect(fetch.mock.calls[0][0].pathname).toBe(
      "/route/v1/driving/80,26;81,27",
    )
    await expect(roadTravelMinutes([80, 26], [81, 27])).resolves.toBeUndefined()
  } finally {
    fetch.mockRestore()
    if (prior === undefined) delete process.env.CLUB_OSRM_ORIGIN
    else process.env.CLUB_OSRM_ORIGIN = prior
  }
})

test("the Lucknow trial classifies its pickup and all three fixture pins", () => {
  const fixture = require("../../../../../docs/trials/lucknow-locality.json")
  expect(isInDeliveryArea(fixture.pickup, fixture.boundary)).toBe(true)
  for (const check of fixture.checks) {
    expect(isInDeliveryArea(check.pin, fixture.boundary)).toBe(check.eligible)
  }
})
