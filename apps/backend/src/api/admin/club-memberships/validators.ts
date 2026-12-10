import { z } from "@medusajs/framework/zod"

export const reviewMembershipBody = z.object({
  membership_number: z.string().trim().min(1).max(80).toUpperCase(),
  customer_id: z.string().trim().min(1),
  cardholder_name: z.string().trim().min(1).max(160),
  status: z.enum(["approved", "suspended"]),
  expires_at: z.string().datetime({ offset: true }),
}).strict()

export type ReviewMembershipBody = z.infer<typeof reviewMembershipBody>
