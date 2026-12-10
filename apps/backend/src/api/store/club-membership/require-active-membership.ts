import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
  MedusaNextFunction,
} from "@medusajs/framework/http"
import { CLUB_MEMBERSHIP_MODULE } from "../../../modules/club-membership"
import type { ClubMembershipService } from "../../../modules/club-membership/service"

export async function requireActiveMembership(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction,
) {
  const customerId = (req as Partial<AuthenticatedMedusaRequest>).auth_context
    ?.actor_id

  if (!customerId) {
    res.status(401).json({ message: "Sign in to access the club store." })
    return
  }

  const memberships = req.scope.resolve<ClubMembershipService>(
    CLUB_MEMBERSHIP_MODULE,
  )
  if (!(await memberships.canShop(customerId))) {
    res.status(403).json({ message: "An active club membership is required." })
    return
  }

  next()
}
