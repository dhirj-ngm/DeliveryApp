import { MedusaService } from "@medusajs/framework/utils"
import { DeliveryJob } from "./models/delivery-job"

import { RiderShift } from "./models/rider-shift"

export class ClubDeliveryService extends MedusaService({
  DeliveryJob,
  RiderShift,
}) {}
