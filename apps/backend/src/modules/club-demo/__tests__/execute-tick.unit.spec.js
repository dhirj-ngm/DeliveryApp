import { executeDemoTick } from "../execute-tick"

const order = {
  id: "order_demo",
  groups: [
    { department: "groceries", ready: false, fingerprint: "milk" },
    { department: "kitchen", ready: false, fingerprint: "sandwich" },
  ],
}

test("routes a single action to the correct synthetic actor", async () => {
  const request = jest.fn().mockResolvedValue({ order })
  const human = jest.fn()

  await expect(
    executeDemoTick({
      load: async () => ({ order, humanRole: "groceries", scenario: "cash" }),
      actors: { groceries: human, kitchen: request },
    }),
  ).resolves.toMatchObject({ status: "acted", action: { role: "kitchen" } })

  expect(request).toHaveBeenCalledWith({
    method: "POST",
    path: "/admin/club-order-queue/order_demo",
    body: { department: "kitchen", fingerprint: "sandwich" },
  })
  expect(human).not.toHaveBeenCalled()
})

test("uses the synthetic member checkout with an encoded cart ID", async () => {
  const prepareMemberCart = jest.fn().mockResolvedValue("cart/demo")
  const request = jest.fn().mockResolvedValue({ type: "order" })

  await executeDemoTick({
    load: async () => ({ humanRole: "rider", scenario: "cash" }),
    actors: { member: request },
    prepareMemberCart,
  })

  expect(prepareMemberCart).toHaveBeenCalledWith("cash")
  expect(request).toHaveBeenCalledWith({
    method: "POST",
    path: "/store/carts/cart%2Fdemo/complete",
  })
})

test("does not substitute another actor when the required identity is absent", async () => {
  const request = jest.fn()
  await expect(
    executeDemoTick({
      load: async () => ({ order, humanRole: "member", scenario: "prepaid" }),
      actors: { kitchen: request },
    }),
  ).resolves.toEqual({ status: "actor_unavailable", role: "groceries" })
  expect(request).not.toHaveBeenCalled()
})

test.each([
  [1, "kitchen", "model"],
  [99, "groceries", "rules"],
])(
  "uses only eligible candidates for decision index %s",
  async (index, role, decisionSource) => {
    const request = jest.fn().mockResolvedValue({ order })
    const result = await executeDemoTick({
      load: async () => ({ order, humanRole: "member", scenario: "cash" }),
      actors: { groceries: request, kitchen: request },
      chooseAction: async () => index,
    })
    expect(result).toMatchObject({
      status: "acted",
      action: { role },
      decisionSource,
    })
    expect(request).toHaveBeenCalledTimes(1)
  },
)
