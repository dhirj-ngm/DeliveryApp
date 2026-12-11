import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { CLUB_DEMO_MODULE } from "../../../modules/club-demo"
import type { ClubDemoService } from "../../../modules/club-demo/service"
import { createDemoRunWorkflow } from "../../../workflows/club-demo/create-demo-run"
import { getClubStaffRole } from "../_middleware/club-staff-access"
import type { CreateDemoRunBody } from "./validators"

export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  if (getClubStaffRole(req) !== "manager") {
    res.status(403).json({ message: "Demo manager access is required." })
    return
  }
  const service = req.scope.resolve<ClubDemoService>(CLUB_DEMO_MODULE)
  const runs = await service.listDemoRuns(
    { owner_id: req.auth_context.actor_id },
    { take: 20, order: { created_at: "DESC" } },
  )
  res.setHeader("Cache-Control", "private, no-store")
  res.json({ runs })
}

export async function POST(
  req: AuthenticatedMedusaRequest<CreateDemoRunBody>,
  res: MedusaResponse,
) {
  if (getClubStaffRole(req) !== "manager") {
    res.status(403).json({ message: "Demo manager access is required." })
    return
  }
  const { result } = await createDemoRunWorkflow(req.scope).run({
    input: { ...req.validatedBody, owner_id: req.auth_context.actor_id },
  })
  res.status(201).json({ run: result })
}
