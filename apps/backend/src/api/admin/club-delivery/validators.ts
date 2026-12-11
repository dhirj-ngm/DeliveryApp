import { z } from "@medusajs/framework/zod"
import { deskActions, riderActions } from "../../../lib/club-dispatch"

export const deliveryActionBody = z.discriminatedUnion("action", [
  z
    .object({
      action: z.enum([...riderActions, ...deskActions]),
      job_id: z.string().min(1),
    })
    .strict(),
  z
    .object({
      action: z.literal("start_shift"),
      pickup_minutes: z.number().int().min(1).max(60).optional(),
    })
    .strict(),
  z.object({ action: z.literal("end_shift") }).strict(),
])

export type DeliveryActionBody = z.infer<typeof deliveryActionBody>
