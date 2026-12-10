import type {
  MedusaNextFunction,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"

export async function requireAddressDelivery(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction,
) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const {
    data: [cart],
  } = await query.graph({
    entity: "cart",
    fields: [
      "shipping_address.address_1",
      "shipping_methods.shipping_option_id",
    ],
    filters: { id: req.params.id },
  })
  const options = [
    ...new Set(
      cart?.shipping_methods?.flatMap((method) =>
        method?.shipping_option_id ? [method.shipping_option_id] : [],
      ) ?? [],
    ),
  ]

  if (cart?.shipping_address?.address_1?.trim() && options.length) {
    const { data } = await query.graph({
      entity: "shipping_option",
      fields: ["id", "service_zone.fulfillment_set.type"],
      filters: { id: options },
    })
    if (
      data.length === options.length &&
      data.every(
        (option) => option.service_zone?.fulfillment_set?.type === "shipping",
      )
    ) {
      next()
      return
    }
  }

  res
    .status(400)
    .json({
      message: "Choose delivery to a street address before placing the order.",
    })
}
