import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import {
  createStep,
  createWorkflow,
  StepResponse,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import { CLUB_MEMBERSHIP_MODULE } from "../../modules/club-membership"
import type { ClubMembershipService } from "../../modules/club-membership/service"

type ReviewMembershipInput = {
  membership_number: string
  customer_id: string
  cardholder_name: string
  status: "approved" | "suspended"
  expires_at: string
  reviewed_by: string
}

const reviewMembership = createStep(
  "review-membership",
  async (input: ReviewMembershipInput, { container }) => {
    const memberships = container.resolve<ClubMembershipService>(
      CLUB_MEMBERSHIP_MODULE
    )
    const [existing] = await memberships.listClubMemberships({
      membership_number: input.membership_number,
    })
    if (
      (existing && existing.customer_id !== input.customer_id) ||
      (!existing && input.status === "suspended")
    ) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Only an existing membership can be suspended, and its account cannot be changed."
      )
    }

    const query = container.resolve(ContainerRegistrationKeys.QUERY)
    const { data: [customer] } = await query.graph({
      entity: "customer",
      fields: ["id", "has_account"],
      filters: { id: input.customer_id },
    })
    if (!customer?.has_account) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Select a customer with a registered account."
      )
    }

    const reviewedAt = new Date()
    const expiresAt = new Date(input.expires_at)
    if (input.status === "approved" && expiresAt <= reviewedAt) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Approved memberships need a future expiry date."
      )
    }

    const record = { ...input, expires_at: expiresAt, reviewed_at: reviewedAt }
    const result = existing
      ? await memberships.updateClubMemberships({ id: existing.id, ...record })
      : await memberships.createClubMemberships(record)

    return new StepResponse(result)
  }
)

export const reviewClubMembershipWorkflow = createWorkflow(
  "review-club-membership",
  (input: ReviewMembershipInput) => new WorkflowResponse(reviewMembership(input))
)
