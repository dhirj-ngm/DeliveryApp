import { z } from "@medusajs/framework/zod"
import { departments } from "../../../lib/club-order-queue"

export const markReadyBody = z
  .object({
    department: z.enum(departments),
    fingerprint: z.string().min(1).max(100_000),
  })
  .strict()

export type MarkReadyBody = z.infer<typeof markReadyBody>

export const confirmPackingBody = z
  .object({
    fingerprint: z.string().min(1).max(200_000),
  })
  .strict()

export type ConfirmPackingBody = z.infer<typeof confirmPackingBody>
