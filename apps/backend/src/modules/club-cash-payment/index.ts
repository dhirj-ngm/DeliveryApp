import { ModuleProvider, Modules } from "@medusajs/framework/utils"
import { ClubCashPaymentService } from "./service"

export default ModuleProvider(Modules.PAYMENT, {
  services: [ClubCashPaymentService],
})
