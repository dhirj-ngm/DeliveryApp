export type RoleAction = { role: string; action: string }

export async function selectSimulationAction<A extends RoleAction, C>(
  candidates: readonly A[],
  humanRole: string,
  context: C,
  choose?: (actions: readonly A[], context: C) => Promise<number | undefined>,
) {
  const eligible = candidates.filter(({ role }) => role !== humanRole)
  if (!eligible.length) return
  let index: number | undefined
  if (eligible.length > 1 && choose) {
    try {
      index = await choose(eligible, context)
    } catch {
      // A model outage must not stop a playable run.
    }
  }
  const valid = typeof index === "number" && Number.isInteger(index) &&
    index >= 0 && index < eligible.length
  return { action: eligible[valid ? index! : 0], decisionSource: valid ? "model" as const : "rules" as const }
}
