import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"
import type {
  AuthenticatedMedusaRequest,
  MedusaNextFunction,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"

type StaffRole =
  | "manager"
  | "membership"
  | "inventory"
  | "groceries"
  | "kitchen"
  | "packing"
  | "dispatch"
  | "rider"

const roles = new Set<StaffRole>([
  "manager",
  "membership",
  "inventory",
  "groceries",
  "kitchen",
  "packing",
  "dispatch",
  "rider",
])

function loadStaffRoles() {
  const configuration = process.env.CLUB_STAFF_ROLES
  if (!configuration) return undefined
  const entries: unknown = JSON.parse(configuration)

  if (typeof entries !== "object" || !entries || Array.isArray(entries)) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "CLUB_STAFF_ROLES must map staff user IDs to roles.",
    )
  }

  const assignment = new Map<string, StaffRole>()
  for (const [id, role] of Object.entries(entries)) {
    if (!id || !roles.has(role as StaffRole)) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "CLUB_STAFF_ROLES contains an invalid user or role.",
      )
    }
    assignment.set(id, role as StaffRole)
  }
  if (![...assignment.values()].includes("manager")) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "CLUB_STAFF_ROLES requires at least one manager.",
    )
  }
  return assignment
}

// Medusa Admin loads these resources before mounting a desk route.
const adminShellReads = new Set([
  "/admin/users/me",
  "/admin/stores",
  "/admin/modules",
  "/admin/layouts/sidebar/configuration",
])

const staffRoles = loadStaffRoles()

export const configuredRiderIds = () =>
  [...(staffRoles?.entries() ?? [])]
    .filter(([, role]) => role === "rider")
    .map(([id]) => id)

export function getClubStaffRole(req: MedusaRequest): StaffRole | undefined {
  const actorId = (req as Partial<AuthenticatedMedusaRequest>).auth_context
    ?.actor_id
  if (!actorId) return undefined
  return staffRoles ? staffRoles.get(actorId) : "manager"
}

export async function requireClubStaffAccess(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction,
) {
  // Installations using the starter's single demo admin can omit the role map.
  if (!staffRoles) return next()

  const role = getClubStaffRole(req)
  const path = req.originalUrl.split("?")[0].replace(/\/$/, "")
  const read = req.method === "GET" || req.method === "HEAD"

  const product = /^\/admin\/products\/([^/]+)$/.exec(path)
  if (role === "kitchen" && req.method === "POST" && product) {
    const body = req.body as Record<string, unknown> | undefined
    if (
      body &&
      Object.keys(body).length === 1 &&
      (body.status === "published" || body.status === "draft")
    ) {
      const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
      const {
        data: [record],
      } = await query.graph({
        entity: "product",
        fields: ["metadata"],
        filters: { id: product[1] },
      })
      if (record?.metadata?.department === "kitchen") {
        next()
        return
      }
    }
  }

  if (
    role === "manager" ||
    (role && read && adminShellReads.has(path)) ||
    ((role === "rider" || role === "dispatch") &&
      path === "/admin/club-delivery") ||
    (role === "kitchen" &&
      read &&
      (path === "/admin/products" || Boolean(product))) ||
    (role === "membership" &&
      (path === "/admin/club-memberships" ||
        (read && path === "/admin/customers"))) ||
    (role === "inventory" &&
      (/^\/admin\/(products|inventory-items)(\/|$)/.test(path) ||
        (read && /^\/admin\/stock-locations(\/|$)/.test(path)))) ||
    ((role === "groceries" || role === "kitchen" || role === "packing") &&
      read &&
      path === "/admin/club-order-queue") ||
    (role === "packing" &&
      req.method === "POST" &&
      /^\/admin\/club-order-queue\/[^/]+\/pack$/.test(path)) ||
    ((role === "groceries" || role === "kitchen") &&
      req.method === "POST" &&
      /^\/admin\/club-order-queue\/[^/]+$/.test(path))
  ) {
    next()
    return
  }

  res
    .status(403)
    .json({ message: "This action is outside your club staff role." })
}
