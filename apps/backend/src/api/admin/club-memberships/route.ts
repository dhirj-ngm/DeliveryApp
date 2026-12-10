import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { reviewClubMembershipWorkflow } from "../../../workflows/club-membership/review-membership"
import { CLUB_MEMBERSHIP_MODULE } from "../../../modules/club-membership"
import type { ClubMembershipService } from "../../../modules/club-membership/service"
import type { ReviewMembershipBody } from "./validators"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const customerId = req.query.customer_id
  if (typeof customerId !== "string" || !customerId.trim()) {
    res.status(400).json({ message: "A customer ID is required." })
    return
  }

  const memberships = req.scope.resolve<ClubMembershipService>(
    CLUB_MEMBERSHIP_MODULE,
  )
  const [membership] = await memberships.listClubMemberships({
    customer_id: customerId,
  })

  res.json({ membership: membership ?? null })
}

export async function POST(
  req: AuthenticatedMedusaRequest<ReviewMembershipBody>,
  res: MedusaResponse,
) {
  const { result } = await reviewClubMembershipWorkflow(req.scope).run({
    input: {
      ...req.validatedBody,
      reviewed_by: req.auth_context.actor_id,
    },
  })

  res.json({ membership: result })
}
