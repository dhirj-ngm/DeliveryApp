import { demoOrderScope } from "../order-scope"
import { loadDemoRuntime } from "../runtime-config"
import { demoRoles } from "../scenario"

function profile(key) {
  return {
    key,
    actors: Object.fromEntries(
      demoRoles.map((role) => {
        const id = `${key}_${role}`
        const claim = Buffer.from(
          JSON.stringify({
            actor_id: id,
            actor_type: role === "member" ? "customer" : "user",
          }),
        ).toString("base64url")
        return [role, { id, token: `header.${claim}.signature` }]
      }),
    ),
  }
}

const prior = process.env.CLUB_DEMO_CONFIG
afterEach(() => {
  if (prior === undefined) delete process.env.CLUB_DEMO_CONFIG
  else process.env.CLUB_DEMO_CONFIG = prior
})

function configure(groups) {
  process.env.CLUB_DEMO_CONFIG = JSON.stringify({
    origin: "http://127.0.0.1:9000",
    publishable_key: "demo",
    groups,
    cart: {
      region_id: "region",
      sales_channel_id: "channel",
      shipping_option_id: "shipping",
      items: [{ variant_id: "milk", quantity: 1 }],
      address: {
        first_name: "Trial",
        last_name: "Member",
        address_1: "12 Sample Road",
        city: "Demo",
        postal_code: "1000",
        country_code: "dk",
      },
    },
  })
}

test("each actor is scoped to the order for its own group", async () => {
  configure([profile("first"), profile("second"), profile("unclaimed")])
  const service = {
    listDemoRuns: jest.fn(async ({ group_key }) =>
      group_key === "unclaimed" ? [] : [{ order_id: `order_${group_key}` }],
    ),
  }
  const container = { resolve: () => service }

  await expect(demoOrderScope(container, "first_kitchen")).resolves.toBe(
    "order_first",
  )
  await expect(demoOrderScope(container, "second_rider")).resolves.toBe(
    "order_second",
  )
  await expect(
    demoOrderScope(container, "unclaimed_packing"),
  ).resolves.toBeNull()
  await expect(
    demoOrderScope(container, "normal_staff"),
  ).resolves.toBeUndefined()
})

test("rejects reusing a signed-in actor in a second group", () => {
  const first = profile("first")
  const second = profile("second")
  second.actors.rider = first.actors.rider
  configure([first, second])
  expect(loadDemoRuntime).toThrow("A demo actor appears more than once.")
})

test("rejects a token issued for a different role actor", () => {
  const first = profile("first")
  first.actors.rider.token = first.actors.dispatch.token
  configure([first])
  expect(loadDemoRuntime).toThrow("A demo actor token does not match")
})
