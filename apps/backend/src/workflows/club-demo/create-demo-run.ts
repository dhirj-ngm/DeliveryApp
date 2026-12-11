import {
  createStep,
  createWorkflow,
  StepResponse,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import { CLUB_DEMO_MODULE } from "../../modules/club-demo"
import type { DemoRole, demoScenarios } from "../../modules/club-demo/scenario"
import type { ClubDemoService } from "../../modules/club-demo/service"

type CreateDemoRunInput = {
  owner_id: string
  human_role: DemoRole
  scenario: (typeof demoScenarios)[number]
}

const createDemoRun = createStep(
  "create-demo-run",
  async (input: CreateDemoRunInput, { container }) => {
    const service = container.resolve<ClubDemoService>(CLUB_DEMO_MODULE)
    return new StepResponse(await service.createDemoRuns(input))
  },
)

export const createDemoRunWorkflow = createWorkflow(
  "create-demo-run",
  (input: CreateDemoRunInput) => new WorkflowResponse(createDemoRun(input)),
)
