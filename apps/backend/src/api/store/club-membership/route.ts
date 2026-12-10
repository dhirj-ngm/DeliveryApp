import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { CLUB_MEMBERSHIP_MODULE } from "../../../modules/club-membership"
import type { ClubMembershipService } from "../../../modules/club-membership/service"

export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) {
  const memberships = req.scope.resolve<ClubMembershipService>(
    CLUB_MEMBERSHIP_MODULE
  )

  res.json({ can_shop: await memberships.canShop(req.auth_context.actor_id) })
}
