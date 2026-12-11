import { sdk } from "@lib/config"
import { getAuthHeaders } from "@lib/data/cookies"
import { FetchError } from "@medusajs/js-sdk"

export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const headers = await getAuthHeaders()
  if (!headers.authorization) return new Response(null, { status: 401 })
  const { id } = await params
  try {
    const delivery = await sdk.client.fetch(
      `/store/club-delivery/${encodeURIComponent(id)}`,
      { headers, cache: "no-store" },
    )
    return Response.json(delivery, {
      headers: { "Cache-Control": "private, no-store" },
    })
  } catch (error) {
    const status = error instanceof FetchError ? error.status : undefined
    return new Response(null, {
      status: status === 401 || status === 404 ? status : 502,
    })
  }
}
