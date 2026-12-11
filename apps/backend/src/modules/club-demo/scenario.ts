import type { Department } from "../../lib/club-order-queue"
import type { DeliveryStatus } from "../../lib/club-dispatch"

export const demoRoles = [
  "member",
  "groceries",
  "kitchen",
  "packing",
  "rider",
  "dispatch",
] as const
export type DemoRole = (typeof demoRoles)[number]
export const demoScenarios = ["prepaid", "cash", "unreachable"] as const

export type DemoAction =
  | { role: "member"; action: "place_order"; payment: "prepaid" | "cash" }
  | {
      role: Department
      action: "mark_ready"
      orderId: string
      fingerprint: string
    }
  | {
      role: "packing"
      action: "confirm_packing"
      orderId: string
      fingerprint: string
    }
  | {
      role: "rider"
      action:
        | "accept"
        | "pickup"
        | "collect_cash"
        | "deliver"
        | "report_unreachable"
        | "confirm_return"
      jobId: string
    }
  | { role: "dispatch"; action: "return_to_club"; jobId: string }

export type DemoRun = {
  humanRole: DemoRole
  scenario: (typeof demoScenarios)[number]
  order?: {
    id: string
    groups: { department: Department; ready: boolean; fingerprint: string }[]
    packingFingerprint?: string
    delivery?: { id: string; status: DeliveryStatus; cashDue: boolean }
  }
}

// The worker can run only these actions. The actual order and delivery APIs
// still validate identity, desk permissions, and the current state.
export function planDemoActions(run: DemoRun): DemoAction[] {
  const { order, humanRole, scenario } = run
  const actions: DemoAction[] = []

  if (!order) {
    actions.push({
      role: "member",
      action: "place_order",
      payment: scenario === "cash" ? "cash" : "prepaid",
    })
  } else if (order.delivery && order.delivery.status !== "awaiting_rider") {
    const jobId = order.delivery.id
    switch (order.delivery.status) {
      case "offered":
        actions.push({ role: "rider", action: "accept", jobId })
        break
      case "accepted":
        actions.push({ role: "rider", action: "pickup", jobId })
        break
      case "picked_up":
        actions.push({
          role: "rider",
          action:
            scenario === "unreachable"
              ? "report_unreachable"
              : order.delivery.cashDue
                ? "collect_cash"
                : "deliver",
          jobId,
        })
        break
      case "unreachable":
        actions.push({ role: "dispatch", action: "return_to_club", jobId })
        break
      case "returning":
        actions.push({ role: "rider", action: "confirm_return", jobId })
        break
    }
  } else {
    for (const group of order.groups) {
      if (group.ready) continue
      actions.push({
        role: group.department,
        action: "mark_ready",
        orderId: order.id,
        fingerprint: group.fingerprint,
      })
    }
    if (!actions.length && order.packingFingerprint) {
      actions.push({
        role: "packing",
        action: "confirm_packing",
        orderId: order.id,
        fingerprint: order.packingFingerprint,
      })
    }
  }

  return actions.filter(({ role }) => role !== humanRole)
}
