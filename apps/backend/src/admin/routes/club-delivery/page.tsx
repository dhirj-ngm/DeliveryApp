import { defineRouteConfig } from "@medusajs/admin-sdk"
import {
  Badge,
  Button,
  Container,
  Heading,
  Input,
  Label,
  Text,
  usePrompt,
} from "@medusajs/ui"
import { useEffect, useState } from "react"
import { transition, type DeliveryStatus } from "../../../lib/club-dispatch"

const labels = {
  awaiting_rider: "Awaiting rider",
  offered: "Rider offer",
  accepted: "Accepted",
  picked_up: "Out for delivery",
  unreachable: "Customer unreachable",
  returning: "Return to club",
  returned: "Returned",
  delivered: "Delivered",
}

const actions = {
  accept: "Accept",
  decline: "Decline",
  pickup: "Confirm pickup",
  collect_cash: "Payment collected",
  deliver: "Delivered",
  report_unreachable: "Customer unreachable",
  confirm_return: "Confirm return",
  retry_delivery: "Retry delivery",
  return_to_club: "Return to club",
  requeue_return: "Requeue returned order",
  reoffer: "Retry rider offers",
} as const

type Job = {
  id: string
  display_id: number
  status: DeliveryStatus
  eta_at: string | null
  offer_expires_at: string | null
  issue_deadline_at: string | null
  cash_due: number | null
  currency_code: string
  address: {
    first_name: string
    last_name: string
    address_1: string
    address_2?: string
    city: string
    postal_code: string
    phone?: string
  } | null
  timeline: { action: string; at: string }[]
  exhausted_offers: boolean
}
type Desk = {
  role: "rider" | "dispatch" | "manager"
  jobs: Job[]
  shift: { online: boolean; remaining_ms: number } | null
}
type JobAction = keyof typeof actions

function jobActions(job: Job, role: Desk["role"]): JobAction[] {
  if (role !== "rider") {
    return job.status === "unreachable"
      ? ["retry_delivery", "return_to_club"]
      : job.status === "returned"
        ? ["requeue_return"]
        : job.status === "awaiting_rider" && job.exhausted_offers
          ? ["reoffer"]
          : []
  }
  if (job.status === "offered") return ["accept", "decline"]
  if (job.status === "accepted") return ["pickup"]
  if (job.status === "picked_up")
    return [
      job.cash_due != null ? "collect_cash" : "deliver",
      "report_unreachable",
    ]
  return job.status === "returning" ? ["confirm_return"] : []
}

const formatTime = (value: string) =>
  new Date(value).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  })

const DeliveryDesk = () => {
  const [desk, setDesk] = useState<Desk | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [pickup, setPickup] = useState("5")
  const prompt = usePrompt()

  async function load() {
    const response = await fetch("/admin/club-delivery", { cache: "no-store" })
    if (!response.ok) throw new Error("Could not open the delivery desk.")
    setDesk(await response.json())
  }

  useEffect(() => {
    const refresh = () => void load().catch((cause) => setError(cause.message))
    refresh()
    const timer = window.setInterval(refresh, 10_000)
    return () => window.clearInterval(timer)
  }, [])

  async function send(
    action: JobAction | "start_shift" | "end_shift",
    jobId?: string,
  ) {
    if (
      action === "collect_cash" &&
      !(await prompt({
        title: "Confirm payment collected?",
        description: "Confirm the member has handed you the full cash amount.",
        confirmText: "Confirm collection",
      }))
    )
      return

    setBusy(true)
    setError("")
    try {
      const response = await fetch("/admin/club-delivery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "start_shift"
            ? {
                action,
                pickup_minutes: Number(pickup),
              }
            : jobId
              ? { action, job_id: jobId }
              : { action },
        ),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.message ?? "Delivery action failed.")
      await load()
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Delivery action failed.",
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Container className="flex flex-col gap-4">
        <Heading>
          {desk?.role === "rider" ? "Rider Desk" : "Order Monitoring Desk"}
        </Heading>
        {desk?.shift && (
          <div className="flex flex-wrap items-end gap-3">
            <Badge color={desk.shift.online ? "green" : "grey"}>
              {desk.shift.online ? "On shift" : "Off shift"}
            </Badge>
            <Text>
              {Math.floor(desk.shift.remaining_ms / 60_000)} minutes remaining
              today
            </Text>
            {!desk.shift.online && (
              <div>
                <Label htmlFor="pickup-minutes">
                  Minutes to the club (demo)
                </Label>
                <Input
                  id="pickup-minutes"
                  type="number"
                  min={1}
                  max={60}
                  value={pickup}
                  onChange={(event) => setPickup(event.target.value)}
                />
              </div>
            )}
            <Button
              disabled={busy}
              onClick={() =>
                void send(desk.shift?.online ? "end_shift" : "start_shift")
              }
            >
              {desk.shift.online ? "End shift" : "Start shift"}
            </Button>
          </div>
        )}
        {error && (
          <Text role="alert" className="text-ui-fg-error">
            {error}
          </Text>
        )}
        {desk && !desk.jobs.length && <Text>No active deliveries.</Text>}
      </Container>
      {desk?.jobs.map((job) => (
        <Container key={job.id} className="flex flex-col gap-3">
          <div className="flex flex-wrap justify-between gap-2">
            <Heading level="h2">Order #{job.display_id}</Heading>
            <Badge>{labels[job.status]}</Badge>
          </div>
          {job.eta_at && (
            <Text>Estimated arrival {formatTime(job.eta_at)}</Text>
          )}
          {job.status === "offered" && job.offer_expires_at && (
            <Text>Offer expires at {formatTime(job.offer_expires_at)}</Text>
          )}
          {job.status === "unreachable" && job.issue_deadline_at && (
            <Text>
              Return to the club if dispatch hasn’t responded by{" "}
              {formatTime(job.issue_deadline_at)}.
            </Text>
          )}
          {job.address && (
            <div>
              <Text>
                {job.address.first_name} {job.address.last_name}
              </Text>
              <Text>
                {[
                  job.address.address_1,
                  job.address.address_2,
                  job.address.city,
                  job.address.postal_code,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </Text>
              {job.address.phone && (
                <a
                  className="text-ui-fg-interactive"
                  href={`tel:${job.address.phone}`}
                >
                  {job.address.phone}
                </a>
              )}
            </div>
          )}
          {job.cash_due != null && (
            <Text>
              Cash due:{" "}
              {new Intl.NumberFormat(undefined, {
                style: "currency",
                currency: job.currency_code.toUpperCase(),
              }).format(job.cash_due)}
            </Text>
          )}
          <div className="flex flex-wrap gap-2">
            {jobActions(job, desk.role)
              .filter((action) => transition[action].from === job.status)
              .map((action) => (
                <Button
                  key={action}
                  size="small"
                  disabled={busy}
                  onClick={() => void send(action, job.id)}
                >
                  {actions[action]}
                </Button>
              ))}
          </div>
          {desk.role !== "rider" && job.timeline.length > 0 && (
            <ol className="flex flex-col gap-1 text-ui-fg-subtle">
              {job.timeline.map((entry, index) => (
                <li key={`${entry.at}-${index}`}>
                  <Text size="small">
                    {formatTime(entry.at)} · {entry.action.replaceAll("_", " ")}
                  </Text>
                </li>
              ))}
            </ol>
          )}
        </Container>
      ))}
    </div>
  )
}

export const config = defineRouteConfig({ label: "Delivery Desk" })
export default DeliveryDesk
