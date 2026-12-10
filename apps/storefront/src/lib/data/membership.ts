import "server-only"

import { cache } from "react"
import { sdk } from "@lib/config"
import { getAuthHeaders } from "./cookies"

export const canShopAtClub = cache(async () => {
  const headers = await getAuthHeaders()
  if (!headers.authorization) return false

  try {
    const { can_shop } = await sdk.client.fetch<{ can_shop: boolean }>(
      "/store/club-membership",
      { headers, cache: "no-store" },
    )
    return can_shop
  } catch {
    return false
  }
})
