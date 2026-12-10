import { model } from "@medusajs/framework/utils"

export const ClubMembership = model.define("club_membership", {
  id: model.id().primaryKey(),
  membership_number: model.text().unique(),
  customer_id: model.text().unique(),
  cardholder_name: model.text(),
  status: model.enum(["pending", "approved", "suspended"]).default("pending"),
  expires_at: model.dateTime(),
  reviewed_by: model.text().nullable(),
  reviewed_at: model.dateTime().nullable(),
})
