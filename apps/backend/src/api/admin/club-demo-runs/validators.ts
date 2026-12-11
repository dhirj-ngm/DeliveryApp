import { z } from "@medusajs/framework/zod"
import { demoRoles, demoScenarios } from "../../../modules/club-demo/scenario"

export const createDemoRunBody = z
  .object({
    human_role: z.enum(demoRoles),
    scenario: z.enum(demoScenarios),
  })
  .strict()

export type CreateDemoRunBody = z.infer<typeof createDemoRunBody>
