import { deliveryStatuses } from "../../../lib/club-dispatch"
import { model } from "@medusajs/framework/utils"

export const DeliveryJob = model.define("club_delivery_job", {
  id: model.id().primaryKey(),
  order_id: model.text().unique(),
  status: model.enum([...deliveryStatuses]).default("awaiting_rider"),
  packed_fingerprint: model.text(),
  packed_at: model.dateTime(),
  packed_by: model.text(),
  rider_id: model.text().nullable(),
  offer_expires_at: model.dateTime().nullable(),
  eta_at: model.dateTime().nullable(),
  issue_deadline_at: model.dateTime().nullable(),
  cash_collected_at: model.dateTime().nullable(),
  skipped_riders: model.json().nullable(),
  timeline: model.json().nullable(),
})
