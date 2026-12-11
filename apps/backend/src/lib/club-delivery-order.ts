import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import {
  packingFingerprint,
  queueOrderFields,
  queueProductIds,
  summarizeQueueOrder,
  type QueueOrder,
} from "./club-order-queue"

export async function loadDeliveryOrder(
  container: MedusaContainer,
  orderId: string,
) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const {
    data: [order],
  } = await query.graph({
    entity: "order",
    fields: [
      ...queueOrderFields,
      "total",
      "currency_code",
      "canceled_at",
      "shipping_address.first_name",
      "shipping_address.last_name",
      "shipping_address.address_1",
      "shipping_address.address_2",
      "shipping_address.city",
      "shipping_address.province",
      "shipping_address.postal_code",
      "shipping_address.country_code",
      "shipping_address.phone",
      "payment_collections.payments.id",
      "payment_collections.payments.provider_id",
      "fulfillments.id",
      "fulfillments.metadata",
      "fulfillments.shipped_at",
      "fulfillments.delivered_at",
      "fulfillments.canceled_at",
    ],
    filters: { id: orderId },
  })
  return order
}

export async function packingIsCurrent(
  container: MedusaContainer,
  order: NonNullable<Awaited<ReturnType<typeof loadDeliveryOrder>>>,
  fingerprint: string,
) {
  if (order.status !== "pending" || order.canceled_at) return false
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const queueOrder = order as unknown as QueueOrder
  const ids = queueProductIds([queueOrder])
  const { data: products } = ids.length
    ? await query.graph({
        entity: "product",
        fields: ["id", "metadata"],
        filters: { id: ids },
      })
    : { data: [] }
  const summary = summarizeQueueOrder(
    queueOrder,
    new Map(products.map((product) => [product.id, product])),
  )
  return (
    summary.ready_for_packing && packingFingerprint(summary) === fingerprint
  )
}
