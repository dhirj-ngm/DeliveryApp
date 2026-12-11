import type { DeliveryStatus } from "../../../lib/club-dispatch"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Badge, Button, Container, Heading, Text } from "@medusajs/ui"
import { useEffect, useState } from "react"
import {
  packingFingerprint,
  type summarizeQueueOrder,
} from "../../../lib/club-order-queue"

type QueueOrder = ReturnType<typeof summarizeQueueOrder> & {
  packed?: boolean
  delivery_status?: DeliveryStatus
}
const labels = { groceries: "Groceries", kitchen: "Kitchen" }
const deliveryLabels: Record<DeliveryStatus, string> = {
  awaiting_rider: "Packed · Awaiting rider",
  offered: "Packed · Offer sent",
  accepted: "Packed · Rider assigned",
  picked_up: "Out for delivery",
  unreachable: "Customer unreachable",
  returning: "Returning to the club",
  returned: "Returned to the club",
  delivered: "Delivered",
}
const pageSize = 20
type QueueView = "groceries" | "kitchen" | "packing"
const allViews: QueueView[] = ["groceries", "kitchen", "packing"]

const ClubOrderQueue = () => {
  const [orders, setOrders] = useState<QueueOrder[]>([])
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [view, setView] = useState<QueueView>("groceries")
  const [views, setViews] = useState(allViews)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState("")

  async function load(nextOffset: number) {
    setBusy(true)
    setError("")
    try {
      const response = await fetch(
        `/admin/club-order-queue?offset=${nextOffset}`,
      )
      if (!response.ok) throw new Error("Could not load the order queue.")
      const result: {
        orders: QueueOrder[]
        has_more: boolean
        staff_role: string
      } = await response.json()
      const allowed = allViews.filter(
        (tab) => result.staff_role === "manager" || tab === result.staff_role,
      )
      setViews(allowed)
      setView((current) =>
        allowed.includes(current) ? current : (allowed[0] ?? "packing"),
      )
      setOrders(result.orders)
      setOffset(nextOffset)
      setHasMore(result.has_more)
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not load the order queue.",
      )
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    void load(0)
  }, [])

  async function markReady(
    order: QueueOrder,
    group: QueueOrder["groups"][number],
  ) {
    setBusy(true)
    setError("")
    try {
      const response = await fetch(
        `/admin/club-order-queue/${encodeURIComponent(order.id)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            department: group.department,
            fingerprint: group.fingerprint,
          }),
        },
      )
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.message ?? "Could not mark the items ready.")
      setOrders((current) =>
        current.map((entry) => (entry.id === order.id ? result.order : entry)),
      )
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not mark the items ready.",
      )
    } finally {
      setBusy(false)
    }
  }

  async function confirmPacking(order: QueueOrder) {
    setBusy(true)
    setError("")
    try {
      const response = await fetch(
        `/admin/club-order-queue/${encodeURIComponent(order.id)}/pack`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fingerprint: packingFingerprint(order) }),
        },
      )
      if (!response.ok) {
        const result = await response.json().catch(() => null)
        throw new Error(result?.message ?? "Could not confirm packing.")
      }
      setOrders((current) =>
        current.map((entry) =>
          entry.id === order.id
            ? { ...entry, packed: true, delivery_status: "awaiting_rider" }
            : entry,
        ),
      )
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not confirm packing.",
      )
    } finally {
      setBusy(false)
    }
  }

  const visible = orders.filter(
    (order) =>
      view === "packing" ||
      order.groups.some(
        (group) => group.department === view && group.items.length,
      ),
  )

  return (
    <div className="flex flex-col gap-4">
      <Container className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Heading>Store Order Queue</Heading>
          {view === "kitchen" && (
            <a
              className="text-ui-fg-interactive hover:underline"
              href="/app/club-inventory"
            >
              Menu availability
            </a>
          )}
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void load(offset)}
          >
            Refresh
          </Button>
        </div>
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Queue view"
        >
          {views.map((tab) => (
            <Button
              key={tab}
              aria-pressed={view === tab}
              variant={view === tab ? "primary" : "secondary"}
              onClick={() => setView(tab)}
            >
              {tab === "packing" ? "Packing overview" : labels[tab]}
            </Button>
          ))}
        </div>
        {busy && <Text role="status">Updating order queue…</Text>}
        {error && (
          <Text role="alert" className="text-ui-fg-error">
            {error}
          </Text>
        )}
        {!busy && !error && !visible.length && (
          <Text>No orders in this view on this page.</Text>
        )}
      </Container>
      {visible.map((order) => (
        <Container key={order.id} className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Heading level="h2">Order #{order.display_id}</Heading>
            <Badge color={order.ready_for_packing ? "green" : "grey"}>
              {order.packed
                ? deliveryLabels[order.delivery_status ?? "awaiting_rider"]
                : order.ready_for_packing
                  ? "Ready for packing"
                  : "Preparation pending"}
            </Badge>
          </div>
          {order.groups
            .filter(
              (group) =>
                group.items.length &&
                (view === "packing" || group.department === view),
            )
            .map((group) => (
              <section
                key={group.department}
                className="flex flex-col items-start gap-2"
              >
                <Heading level="h3">{labels[group.department]}</Heading>
                <ul className="list-disc pl-5">
                  {group.items.map((item) => (
                    <li key={item.id}>
                      <Text>
                        {item.quantity} × {item.title}
                      </Text>
                    </li>
                  ))}
                </ul>
                {group.ready ? (
                  <Badge color="green">Ready</Badge>
                ) : (
                  view !== "packing" && (
                    <Button
                      size="small"
                      disabled={busy}
                      onClick={() => void markReady(order, group)}
                    >
                      Mark {labels[group.department].toLowerCase()} ready
                    </Button>
                  )
                )}
              </section>
            ))}
          {view === "packing" && order.ready_for_packing && !order.packed && (
            <div>
              <Button
                size="small"
                disabled={busy}
                onClick={() => void confirmPacking(order)}
              >
                Confirm packed
              </Button>
            </div>
          )}
          {order.unassigned.length > 0 && (
            <Text className="text-ui-fg-error">
              Assign a department to{" "}
              {order.unassigned.map(({ title }) => title).join(", ")} before
              packing.
            </Text>
          )}
        </Container>
      ))}
      {(offset > 0 || hasMore) && (
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            disabled={busy || offset === 0}
            onClick={() => void load(Math.max(0, offset - pageSize))}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            disabled={busy || !hasMore}
            onClick={() => void load(offset + pageSize)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  )
}

export const config = defineRouteConfig({
  label: "Store Order Queue",
  nested: "/orders",
})

export default ClubOrderQueue
