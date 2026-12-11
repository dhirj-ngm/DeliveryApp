import { Module } from "@medusajs/framework/utils"
import { ClubDeliveryService } from "./service"

export const CLUB_DELIVERY_MODULE = "clubDelivery"

export default Module(CLUB_DELIVERY_MODULE, { service: ClubDeliveryService })
