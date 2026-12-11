import { model } from "@medusajs/framework/utils"

export const RiderShift = model.define("club_rider_shift", {
  id: model.id().primaryKey(),
  rider_day: model.text().unique(),
  rider_id: model.text(),
  day: model.text(),
  started_at: model.dateTime().nullable(),
  worked_ms: model.number().default(0),
  pickup_minutes: model.number().default(5),
})
