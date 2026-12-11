import { model } from "@medusajs/framework/utils"
import { demoRoles, demoScenarios } from "../scenario"

export const DemoRun = model
  .define("club_demo_run", {
    id: model.id().primaryKey(),
    owner_id: model.text().index(),
    human_role: model.enum([...demoRoles]),
    scenario: model.enum([...demoScenarios]),
    order_id: model.text().nullable(),
    group_key: model.text().nullable(),
    cart_id: model.text().nullable(),
    last_action: model.text().nullable(),
  })
  .indexes([
    {
      on: ["group_key"],
      unique: true,
      name: "IDX_club_demo_run_group_key_unique",
    },
    {
      on: ["order_id"],
      unique: true,
      name: "IDX_club_demo_run_order_id_unique",
    },
  ])
