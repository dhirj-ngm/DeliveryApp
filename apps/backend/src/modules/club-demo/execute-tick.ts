import {
  planDemoActions,
  type DemoAction,
  type DemoRole,
  type DemoRun,
} from "./scenario"

type RequestAsActor = (request: {
  method: "POST"
  path: string
  body?: Record<string, unknown>
}) => Promise<unknown>

type DemoRunAccess = {
  // The caller holds the run lock while refreshing and executing one action.
  load: () => Promise<DemoRun>
  actors: Partial<Record<DemoRole, RequestAsActor>>
  chooseAction?: (
    actions: readonly DemoAction[],
    scenario: DemoRun["scenario"],
  ) => Promise<number | undefined>
  prepareMemberCart: (payment: "prepaid" | "cash") => Promise<string>
}

function routeFor(action: Exclude<DemoAction, { action: "place_order" }>) {
  if (action.action === "mark_ready" || action.action === "confirm_packing") {
    const order = encodeURIComponent(action.orderId)
    return action.action === "mark_ready"
      ? {
          path: `/admin/club-order-queue/${order}`,
          body: { department: action.role, fingerprint: action.fingerprint },
        }
      : {
          path: `/admin/club-order-queue/${order}/pack`,
          body: { fingerprint: action.fingerprint },
        }
  }

  return {
    path: "/admin/club-delivery",
    body: { action: action.action, job_id: action.jobId },
  }
}

export async function executeDemoTick(run: DemoRunAccess) {
  const snapshot = await run.load()
  const actions = planDemoActions(snapshot)
  if (!actions.length) return { status: "waiting" } as const

  const index =
    actions.length > 1
      ? await run.chooseAction?.(actions, snapshot.scenario)
      : undefined
  const selectedByModel =
    typeof index === "number" &&
    Number.isInteger(index) &&
    index >= 0 &&
    index < actions.length
  const action = actions[selectedByModel ? index : 0]

  const request = run.actors[action.role]
  if (!request)
    return { status: "actor_unavailable", role: action.role } as const

  const target =
    action.action === "place_order"
      ? {
          path: `/store/carts/${encodeURIComponent(
            await run.prepareMemberCart(action.payment),
          )}/complete`,
        }
      : routeFor(action)
  const response = await request({ method: "POST", ...target })

  if (
    action.action === "place_order" &&
    (!response ||
      typeof response !== "object" ||
      !("type" in response) ||
      response.type !== "order")
  ) {
    return { status: "checkout_incomplete", response } as const
  }

  return {
    status: "acted",
    action,
    response,
    decisionSource: selectedByModel ? "model" : "rules",
  } as const
}
