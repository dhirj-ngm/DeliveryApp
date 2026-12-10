import { getAuthHeaders } from "@lib/data/cookies"

export async function POST(request: Request) {
  const headers = await getAuthHeaders()
  if (!headers.authorization) {
    return Response.json(
      { message: "Sign in to search the club store." },
      { status: 401 },
    )
  }

  const backend =
    process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL ?? "http://localhost:9000"
  const key = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
  if (!key) {
    return Response.json(
      { message: "Club search is unavailable." },
      { status: 503 },
    )
  }

  try {
    const result = await fetch(new URL("/store/search", backend), {
      method: "POST",
      headers: {
        ...headers,
        "content-type": "application/json",
        "x-publishable-api-key": key,
      },
      body: await request.text(),
      cache: "no-store",
    })
    return new Response(result.body, {
      status: result.status,
      headers: {
        "content-type": "application/json",
        "cache-control": "private, no-store",
      },
    })
  } catch {
    return Response.json(
      { message: "Club search is unavailable." },
      { status: 502 },
    )
  }
}
