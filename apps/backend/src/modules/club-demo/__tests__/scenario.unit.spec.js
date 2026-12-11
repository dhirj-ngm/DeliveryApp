import { planDemoActions } from "../scenario"

const prep = {
  id: "order_demo",
  groups: [
    { department: "groceries", ready: false, fingerprint: "milk" },
    { department: "kitchen", ready: false, fingerprint: "sandwich" },
  ],
}

test("a human member starts checkout and the simulator prepares both departments", () => {
  expect(planDemoActions({ humanRole: "member", scenario: "cash" })).toEqual([])
  const actions = planDemoActions({
    humanRole: "member",
    scenario: "cash",
    order: prep,
  })
  expect(actions.map(({ role }) => role)).toEqual(["groceries", "kitchen"])
})

test("a human kitchen operator retains preparation control and packing waits", () => {
  const order = {
    ...prep,
    groups: [{ ...prep.groups[0], ready: true }, prep.groups[1]],
  }
  expect(
    planDemoActions({ humanRole: "kitchen", scenario: "prepaid", order }),
  ).toEqual([])
})

test("a human rider retains the offer while a synthetic member can order", () => {
  const run = { humanRole: "rider", scenario: "cash" }
  expect(planDemoActions(run)).toEqual([
    { role: "member", action: "place_order", payment: "cash" },
  ])
  const order = {
    ...prep,
    delivery: { id: "job_demo", status: "offered", cashDue: true },
  }
  expect(planDemoActions({ ...run, order })).toEqual([])
})

test("the cash scenario collects before delivery and the exception goes to dispatch", () => {
  const order = {
    ...prep,
    delivery: { id: "job_demo", status: "picked_up", cashDue: true },
  }
  expect(
    planDemoActions({ humanRole: "member", scenario: "cash", order })[0].action,
  ).toBe("collect_cash")
  const unreachable = {
    ...order,
    delivery: { ...order.delivery, status: "unreachable" },
  }
  expect(
    planDemoActions({
      humanRole: "member",
      scenario: "unreachable",
      order: unreachable,
    })[0].action,
  ).toBe("return_to_club")
  expect(
    planDemoActions({
      humanRole: "dispatch",
      scenario: "unreachable",
      order: unreachable,
    }),
  ).toEqual([])
})
