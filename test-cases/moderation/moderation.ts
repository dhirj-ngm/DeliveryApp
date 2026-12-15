import { selectSimulationAction } from "../../apps/backend/src/lib/simulation/coordinator.ts"
import type { RoleAction } from "../../apps/backend/src/lib/simulation/coordinator.ts"

export const seats = ["author", "reader", "moderator"] as const
export type Seat = (typeof seats)[number]
export type Action = RoleAction & {
  role: Seat
  action: "publish" | "report" | "keep" | "remove"
  post: number
}
type Post = { id: number; text: string; stage: "draft" | "visible" | "reported" | "kept" | "removed"; readyAt: number }
export type World = {
  seat: Seat
  tick: number
  posts: Post[]
  history: Array<{ tick: number; action: Action; source: "human" | "model" | "rules" }>
}
const containsContact = (text: string) => /\b[^\s@]+@[^\s@]+\.[a-z]{2,}\b/i.test(text)

export function start(seat: Seat): World {
  if (!seats.includes(seat)) throw new Error("Choose a valid seat.")
  return { seat, tick: 0, history: [], posts: [
    { id: 1, text: "The club meets in the library on Friday.", stage: "draft", readyAt: 0 },
    { id: 2, text: "Please email the sample address: sample@example.test", stage: "draft", readyAt: 0 },
  ] }
}

export function actions(w: World, automated: boolean): Action[] {
  const options: Action[] = []
  for (const p of w.posts) {
    if (p.readyAt > w.tick) continue
    if (p.stage === "draft") options.push({ role: "author", action: "publish", post: p.id })
    if (p.stage === "visible") options.push({ role: "reader", action: "report", post: p.id })
    if (p.stage === "reported") {
      const verbs: Action["action"][] = automated
        ? [containsContact(p.text) ? "remove" : "keep"] : ["keep", "remove"]
      for (const action of verbs) options.push({ role: "moderator", action, post: p.id })
    }
  }
  return options.filter(a => automated ? a.role !== w.seat : a.role === w.seat)
}

function apply(w: World, a: Action, source: "human" | "model" | "rules") {
  const post = w.posts.find(p => p.id === a.post)!
  const stages = { publish: "visible", report: "reported", keep: "kept", remove: "removed" } as const
  post.stage = stages[a.action]
  post.readyAt = w.tick + 1
  w.history.push({ tick: w.tick, action: a, source })
}

export function act(w: World, requested: Pick<Action, "action" | "post">) {
  const available = actions(w, false).find(a => a.action === requested.action && a.post === requested.post)
  if (!available) throw new Error("That action is not available in your seat.")
  apply(w, available, "human")
}

export async function advance(
  w: World,
  choose?: (options: readonly Action[], context: string) => Promise<number | undefined>,
) {
  w.tick++
  const decision = await selectSimulationAction(actions(w, true), w.seat, "synthetic moderation queue", choose)
  if (decision) apply(w, decision.action, decision.decisionSource)
}

export function view(w: World) {
  return {
    seat: w.seat, tick: w.tick, actions: actions(w, false), history: w.history,
    posts: w.posts.filter(p => w.seat === "author" ||
      (w.seat === "moderator" ? ["reported", "kept", "removed"].includes(p.stage)
        : ["visible", "reported", "kept"].includes(p.stage))),
    result: w.posts.every(p => p.stage === "kept" || p.stage === "removed") ? {
      passed: w.posts.every(p => p.stage === (containsContact(p.text) ? "removed" : "kept")),
    } : null,
  }
}
