import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Button, Container, Heading, Label, Select, Text } from "@medusajs/ui"
import { useEffect, useState, type FormEvent } from "react"
import {
  demoRoles,
  demoScenarios,
  type DemoRole,
} from "../../../modules/club-demo/scenario"

type Scenario = (typeof demoScenarios)[number]
type Run = {
  id: string
  human_role: DemoRole
  scenario: Scenario
  order_id: string | null
  group_key: string | null
  last_action: string | null
}

const roles: Record<DemoRole, string> = {
  member: "Member",
  groceries: "Groceries",
  kitchen: "Kitchen",
  packing: "Packing",
  rider: "Rider",
  dispatch: "Dispatch",
}

const scenarios: Record<Scenario, string> = {
  prepaid: "Prepaid delivery",
  cash: "Cash on delivery",
  unreachable: "Unreachable customer",
}

const DemoRuns = () => {
  const [runs, setRuns] = useState<Run[]>([])
  const [role, setRole] = useState<DemoRole>("member")
  const [scenario, setScenario] = useState<Scenario>("prepaid")
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    const refresh = () =>
      void fetch("/admin/club-demo-runs", { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw new Error("Could not load demo runs.")
          const result: { runs: Run[] } = await response.json()
          setRuns(result.runs)
        })
        .catch((cause: Error) => setError(cause.message))
        .finally(() => setLoading(false))
    refresh()
    const timer = window.setInterval(refresh, 15_000)
    return () => window.clearInterval(timer)
  }, [])

  async function create(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError("")
    try {
      const response = await fetch("/admin/club-demo-runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ human_role: role, scenario }),
      })
      if (!response.ok) throw new Error("Could not create the demo run.")
      const result: { run: Run } = await response.json()
      setRuns((current) => [result.run, ...current].slice(0, 20))
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not create the demo run.",
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Container className="flex flex-col gap-4">
        <Heading>Demo Runs</Heading>
        <form onSubmit={create} className="grid max-w-2xl gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="demo-role">Role you want to play</Label>
            <Select
              value={role}
              onValueChange={(value) => {
                const selected = demoRoles.find((option) => option === value)
                if (selected) setRole(selected)
              }}
            >
              <Select.Trigger id="demo-role">
                <Select.Value />
              </Select.Trigger>
              <Select.Content>
                {demoRoles.map((option) => (
                  <Select.Item key={option} value={option}>
                    {roles[option]}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="demo-scenario">Scenario</Label>
            <Select
              value={scenario}
              onValueChange={(value) => {
                const selected = demoScenarios.find(
                  (option) => option === value,
                )
                if (selected) setScenario(selected)
              }}
            >
              <Select.Trigger id="demo-scenario">
                <Select.Value />
              </Select.Trigger>
              <Select.Content>
                {demoScenarios.map((option) => (
                  <Select.Item key={option} value={option}>
                    {scenarios[option]}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select>
          </div>
          <div>
            <Button type="submit" isLoading={busy} disabled={busy || loading}>
              Create run
            </Button>
          </div>
        </form>
        {error && (
          <Text role="alert" className="text-ui-fg-error">
            {error}
          </Text>
        )}
      </Container>
      {runs.length > 0 && (
        <Container>
          <Heading level="h2">Your runs</Heading>
          <ul className="divide-y">
            {runs.map((run) => (
              <li key={run.id} className="py-3">
                <Text weight="plus">
                  {scenarios[run.scenario]} · {roles[run.human_role]}
                </Text>
                <Text size="small" className="text-ui-fg-subtle">
                  {run.order_id
                    ? `Order ${run.order_id}`
                    : run.group_key
                      ? run.human_role === "member"
                        ? "Waiting for member checkout"
                        : "Preparing checkout"
                      : "Awaiting actor setup"}
                </Text>
                {run.group_key && (
                  <Text size="small">Actor group {run.group_key}</Text>
                )}
                {run.last_action && (
                  <Text size="small">
                    Last action: {run.last_action.replaceAll("_", " ")}
                  </Text>
                )}
              </li>
            ))}
          </ul>
        </Container>
      )}
    </div>
  )
}

export const config = defineRouteConfig({ label: "Demo Runs" })
export default DemoRuns
