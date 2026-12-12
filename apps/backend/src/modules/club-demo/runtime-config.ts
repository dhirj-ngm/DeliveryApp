import { position } from "../../lib/club-locality"
import { MedusaError } from "@medusajs/framework/utils"
import { z } from "@medusajs/framework/zod"
import { demoRoles } from "./scenario"

const actor = z.object({ id: z.string().min(1), token: z.string().min(1) })
const group = z.object({
  key: z.string().min(1),
  actors: z.object({
    member: actor,
    groceries: actor,
    kitchen: actor,
    packing: actor,
    rider: actor,
    dispatch: actor,
  }),
})
const schema = z.object({
  origin: z.string().url(),
  publishable_key: z.string().min(1),
  groups: z.array(group).min(1),
  cart: z.object({
    delivery_pin: position.optional(),
    region_id: z.string().min(1),
    sales_channel_id: z.string().min(1),
    shipping_option_id: z.string().min(1),
    items: z
      .array(
        z.object({
          variant_id: z.string().min(1),
          quantity: z.number().int().positive(),
        }),
      )
      .min(1),
    address: z.object({
      first_name: z.string(),
      last_name: z.string(),
      address_1: z.string(),
      city: z.string(),
      postal_code: z.string(),
      country_code: z.string().length(2),
      phone: z.string().optional(),
    }),
  }),
})

export type DemoRuntime = z.infer<typeof schema>
export type DemoActorGroup = DemoRuntime["groups"][number]

export function loadDemoRuntime(): DemoRuntime | undefined {
  const raw = process.env.CLUB_DEMO_CONFIG
  if (!raw) return
  let config: DemoRuntime
  try {
    config = schema.parse(JSON.parse(raw))
  } catch {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Invalid CLUB_DEMO_CONFIG.",
    )
  }
  const origin = new URL(config.origin)
  if (
    !["http:", "https:"].includes(origin.protocol) ||
    origin.username ||
    origin.password ||
    origin.origin !== config.origin
  ) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "CLUB_DEMO_CONFIG requires a plain backend origin.",
    )
  }
  const keys = new Set<string>()
  const identities = new Set<string>()
  for (const entry of config.groups) {
    if (keys.has(entry.key))
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Duplicate demo actor group.",
      )
    keys.add(entry.key)
    for (const role of demoRoles) {
      const { id: identity, token } = entry.actors[role]
      try {
        const [, payload] = token.split(".")
        const claims = JSON.parse(
          Buffer.from(payload, "base64url").toString("utf8"),
        )
        if (
          claims.actor_id !== identity ||
          claims.actor_type !== (role === "member" ? "customer" : "user")
        ) {
          throw new MedusaError(
            MedusaError.Types.INVALID_DATA,
            "Actor identity mismatch.",
          )
        }
      } catch {
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          "A demo actor token does not match its configured identity.",
        )
      }
      if (identities.has(identity))
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          "A demo actor appears more than once.",
        )
      identities.add(identity)
    }
  }
  return config
}
