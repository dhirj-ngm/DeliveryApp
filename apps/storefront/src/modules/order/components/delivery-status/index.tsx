"use client"

import { useEffect, useState } from "react"

const statuses: Record<string, string> = {
  preparing: "Preparing your order",
  awaiting_rider: "Packed · Awaiting rider",
  offered: "Finding a rider",
  accepted: "Rider heading to the club",
  picked_up: "Out for delivery",
  unreachable: "The rider could not reach you",
  returning: "Returning to the club",
  returned: "Back at the club · Staff reviewing",
  delivered: "Delivered",
  canceled: "Canceled",
}

const events: Record<string, string> = {
  packed: "Order packed",
  accept: "Rider assigned",
  pickup: "Order picked up",
  report_unreachable: "Rider could not reach you",
  return_to_club: "Returning to the club",
  confirm_return: "Returned to the club",
  retry_delivery: "Delivery retry approved",
  deliver: "Delivered",
  collect_cash: "Cash collected",
}

export default function DeliveryStatus({ orderId }: { orderId: string }) {
  const [delivery, setDelivery] = useState<{
    status: string
    eta_at: string | null
    timeline: { action: string; at: string }[]
  } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    async function refresh() {
      try {
        const response = await fetch(
          `/api/order-delivery/${encodeURIComponent(orderId)}`,
          {
            cache: "no-store",
            signal: controller.signal,
          },
        )
        if (response.ok) setDelivery(await response.json())
      } catch {
        // Preserve the last status while the connection recovers.
      }
    }
    void refresh()
    const timer = window.setInterval(refresh, 15_000)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [orderId])

  if (!delivery) return null

  const eta =
    delivery.eta_at &&
    !["delivered", "returning", "returned", "canceled"].includes(
      delivery.status,
    )
      ? new Date(delivery.eta_at)
      : null
  return (
    <section
      className="rounded-md border border-ui-border-base p-4"
      aria-label="Delivery tracking"
    >
      <h2 className="text-lg font-semibold">
        {statuses[delivery.status] ?? "Delivery in progress"}
      </h2>
      {eta && (
        <p>
          Estimated arrival{" "}
          {eta.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
        </p>
      )}
      <ol className="mt-2 space-y-1 text-sm text-ui-fg-subtle">
        {delivery.timeline
          .filter(({ action }) => events[action])
          .map(({ action, at }, index) => (
            <li key={`${at}-${index}`}>
              <time dateTime={at}>
                {new Date(at).toLocaleTimeString([], {
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </time>
              {" · "}
              {events[action]}
            </li>
          ))}
      </ol>
    </section>
  )
}
