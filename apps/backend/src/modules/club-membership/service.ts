import { MedusaService } from "@medusajs/framework/utils"
import { ClubMembership } from "./models/club-membership"

export class ClubMembershipService extends MedusaService({ ClubMembership }) {
  async canShop(customerId: string, now = new Date()): Promise<boolean> {
    const [membership] = await this.listClubMemberships({
      customer_id: customerId,
    })

    return Boolean(
      membership &&
        membership.status === "approved" &&
        membership.expires_at.getTime() > now.getTime()
    )
  }
}
