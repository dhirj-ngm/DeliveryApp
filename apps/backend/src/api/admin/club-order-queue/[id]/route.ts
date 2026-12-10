import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { markDepartmentReadyWorkflow } from "../../../../workflows/club-operations/mark-department-ready"
import { getClubStaffRole } from "../../_middleware/club-staff-access"
import type { MarkReadyBody } from "../validators"

export async function POST(
  req: AuthenticatedMedusaRequest<MarkReadyBody>,
  res: MedusaResponse,
) {
  const role = getClubStaffRole(req)
  if (role !== "manager" && role !== req.validatedBody.department) {
    res
      .status(403)
      .json({ message: "You can only update your department's queue." })
    return
  }

  const { result } = await markDepartmentReadyWorkflow(req.scope).run({
    input: {
      order_id: req.params.id,
      user_id: req.auth_context.actor_id,
      ...req.validatedBody,
    },
  })
  res.json({ order: result })
}
