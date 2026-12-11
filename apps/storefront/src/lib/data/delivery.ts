import "server-only"
import { sdk } from "@lib/config"
import { getAuthHeaders } from "./cookies"

export async function getDeliveryEstimate() {
  const headers = await getAuthHeaders()
  if (!headers.authorization) return null
  return sdk.client
    .fetch<{ minutes: number; longer_than_target: boolean }>(
      "/store/club-delivery-estimate",
      { headers, cache: "no-store" },
    )
    .catch(() => null)
}
