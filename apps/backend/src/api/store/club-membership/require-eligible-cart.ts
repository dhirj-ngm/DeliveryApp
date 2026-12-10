import type {
  AuthenticatedMedusaRequest,
  MedusaNextFunction,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { CLUB_MEMBERSHIP_MODULE } from "../../../modules/club-membership"
import type { ClubMembershipService } from "../../../modules/club-membership/service"

export async function requireEligibleCart(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction
) {
  const customerId = (req as Partial<AuthenticatedMedusaRequest>).auth_context?.actor_id
  if (!customerId) {
    res.status(401).json({ message: "Sign in to complete checkout." })
    return
  }
  const memberships = req.scope.resolve<ClubMembershipService>(
    CLUB_MEMBERSHIP_MODULE
  )
  if (!(await memberships.canShop(customerId))) {
    res.status(403).json({ message: "An active club membership is required." })
    return
  }

  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data: [cart] } = await query.graph({
    entity: "cart",
    fields: ["id"],
    filters: { id: req.params.id, customer_id: customerId },
  })

  if (!cart) {
    res.status(404).json({ message: "Cart not found." })
    return
  }

  next()
}
