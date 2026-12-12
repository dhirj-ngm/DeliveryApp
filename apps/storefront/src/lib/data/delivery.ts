import "server-only"
import { sdk } from "@lib/config"
import { getAuthHeaders } from "./cookies"

export async function getDeliveryEstimate(pin?: [number, number]) {
  const headers = await getAuthHeaders()
  if (!headers.authorization) return null
  return sdk.client
    .fetch<{
      minutes: number
      longer_than_target: boolean
      locality_configured: boolean
      source: string
    }>("/store/club-delivery-estimate", {
      headers,
      cache: "no-store",
      query: pin ? { lon: pin[0], lat: pin[1] } : undefined,
    })
    .catch(() => null)
}
