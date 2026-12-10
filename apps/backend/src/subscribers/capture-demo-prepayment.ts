import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import type {
  ILockingModule,
  IPaymentModuleService,
} from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { capturePaymentWorkflow } from "@medusajs/medusa/core-flows"

const systemPrepayment = "pp_system_default"

export default async function captureDemoPrepayment({
  event: { data },
  container,
}: SubscriberArgs<{ id: string }>) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const {
    data: [order],
  } = await query.graph({
    entity: "order",
    fields: [
      "payment_collections.payments.id",
      "payment_collections.payments.provider_id",
    ],
    filters: { id: data.id },
  })
  const locking = container.resolve<ILockingModule>(Modules.LOCKING)
  const payments = container.resolve<IPaymentModuleService>(Modules.PAYMENT)

  for (const collection of order?.payment_collections ?? []) {
    for (const payment of collection?.payments ?? []) {
      if (payment?.provider_id !== systemPrepayment) continue
      await locking.execute(`club-prepayment:${payment.id}`, async () => {
        const current = await payments.retrievePayment(payment.id)
        if (current.captured_at || current.canceled_at) return
        await capturePaymentWorkflow(container).run({
          input: { payment_id: payment.id },
        })
      })
    }
  }
}

export const config: SubscriberConfig = {
  event: "order.placed",
}
