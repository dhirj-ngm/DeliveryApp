import type { MedusaContainer } from "@medusajs/framework/types"
import { CLUB_DEMO_MODULE } from "./index"
import { loadDemoRuntime } from "./runtime-config"
import type { ClubDemoService } from "./service"

// undefined is a regular actor, null is a reserved demo actor without an order.
export async function demoOrderScope(
  container: MedusaContainer,
  actorId: string | undefined,
): Promise<string | null | undefined> {
  if (!actorId) return undefined
  const group = loadDemoRuntime()?.groups.find(({ actors }) =>
    Object.values(actors).some(({ id }) => id === actorId),
  )
  if (!group) return undefined
  const service = container.resolve<ClubDemoService>(CLUB_DEMO_MODULE)
  const [run] = await service.listDemoRuns({ group_key: group.key })
  return run?.order_id ?? null
}
