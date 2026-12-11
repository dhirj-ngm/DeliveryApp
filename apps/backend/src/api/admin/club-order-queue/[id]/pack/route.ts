import { demoOrderScope } from "../../../../../modules/club-demo/order-scope"
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { confirmPackingWorkflow } from "../../../../../workflows/club-operations/confirm-packing"
import { getClubStaffRole } from "../../../_middleware/club-staff-access"
import type { ConfirmPackingBody } from "../../validators"

export async function POST(
  req: AuthenticatedMedusaRequest<ConfirmPackingBody>,
  res: MedusaResponse,
) {
  const role = getClubStaffRole(req)
  if (role !== "manager" && role !== "packing") {
    res.status(403).json({ message: "Packing access is required." })
    return
  }

  const scopedOrder = await demoOrderScope(req.scope, req.auth_context.actor_id)
  if (scopedOrder !== undefined && scopedOrder !== req.params.id) {
    res.status(404).json({ message: "Order not found." })
    return
  }
  const { result } = await confirmPackingWorkflow(req.scope).run({
    input: {
      order_id: req.params.id,
      user_id: req.auth_context.actor_id,
      fingerprint: req.validatedBody.fingerprint,
    },
  })
  res.json({ delivery_job: { id: result.id, status: result.status } })
}
