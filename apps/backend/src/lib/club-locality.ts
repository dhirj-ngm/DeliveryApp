import { z } from "@medusajs/framework/zod"

export const position = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
])
export type Position = z.infer<typeof position>

const ring = z
  .array(position)
  .min(4)
  .refine((points) => {
    const first = points[0]
    const last = points[points.length - 1]
    return first[0] === last[0] && first[1] === last[1]
  }, "GeoJSON rings must be closed.")
const polygon = z.array(ring).min(1)
const boundary = z.discriminatedUnion("type", [
  z.object({ type: z.literal("Polygon"), coordinates: polygon }),
  z.object({
    type: z.literal("MultiPolygon"),
    coordinates: z.array(polygon).min(1),
  }),
])

type Boundary = z.infer<typeof boundary>
const configSchema = z.object({ pickup: position, boundary })

export function loadClubLocality() {
  const value = process.env.CLUB_LOCALITY_CONFIG
  if (!value) return undefined
  return configSchema.parse(JSON.parse(value))
}

function pointInRing([x, y]: Position, points: Position[]) {
  let inside = false
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]
    const [bx, by] = points[i]
    const dx = bx - ax
    const dy = by - ay
    if (dx === 0 && dy === 0) continue
    const cross = (x - ax) * dy - (y - ay) * dx
    if (
      Math.abs(cross) <= 1e-12 &&
      x >= Math.min(ax, bx) &&
      x <= Math.max(ax, bx) &&
      y >= Math.min(ay, by) &&
      y <= Math.max(ay, by)
    )
      return true
    if (ay > y !== by > y && x < ax + ((y - ay) * dx) / dy) inside = !inside
  }
  return inside
}

export function isInDeliveryArea(point: Position, area: Boundary) {
  const polygons =
    area.type === "Polygon" ? [area.coordinates] : area.coordinates
  return polygons.some(
    ([outer, ...holes]) =>
      pointInRing(point, outer) &&
      !holes.some((hole) => pointInRing(point, hole)),
  )
}

export async function roadTravelMinutes(
  pickup: Position,
  destination: Position,
) {
  const origin = process.env.CLUB_OSRM_ORIGIN
  if (!origin) return undefined

  try {
    const url = new URL(
      `/route/v1/driving/${pickup.join(",")};${destination.join(",")}`,
      origin,
    )
    url.searchParams.set("overview", "false")
    const response = await fetch(url, {
      signal: AbortSignal.timeout(2500),
      redirect: "error",
    })
    if (!response.ok) return undefined
    const result = (await response.json()) as {
      code?: string
      routes?: { duration?: number }[]
    }
    const duration = result.routes?.[0]?.duration
    return result.code === "Ok" &&
      typeof duration === "number" &&
      Number.isFinite(duration) &&
      duration > 0
      ? Math.ceil(duration / 60)
      : undefined
  } catch {
    return undefined
  }
}

export function deliveryPin(
  metadata: Record<string, unknown> | null | undefined,
) {
  const result = position.safeParse(metadata?.club_delivery_pin)
  return result.success ? result.data : undefined
}

export async function orderRoadTravelMinutes(
  metadata: Record<string, unknown> | null | undefined,
) {
  const locality = loadClubLocality()
  const point = deliveryPin(metadata)
  if (!locality || !point || !isInDeliveryArea(point, locality.boundary))
    return undefined
  return roadTravelMinutes(locality.pickup, point)
}
