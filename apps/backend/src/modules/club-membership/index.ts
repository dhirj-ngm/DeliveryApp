import { Module } from "@medusajs/framework/utils"
import { ClubMembershipService } from "./service"

export const CLUB_MEMBERSHIP_MODULE = "clubMembership"

export default Module(CLUB_MEMBERSHIP_MODULE, {
  service: ClubMembershipService,
})
