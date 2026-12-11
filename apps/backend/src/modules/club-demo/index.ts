import { Module } from "@medusajs/framework/utils"
import { ClubDemoService } from "./service"

export const CLUB_DEMO_MODULE = "clubDemo"

export default Module(CLUB_DEMO_MODULE, { service: ClubDemoService })
