import { chooseWithCodex } from "../lib/simulation/codex"
import { chooseWithQwen } from "../modules/club-demo/qwen"
import type { ILockingModule, MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import {
  addShippingMethodToCartWorkflow,
  createCartWorkflow,
  createPaymentCollectionForCartWorkflow,
  createPaymentSessionsWorkflow,
} from "@medusajs/medusa/core-flows"
import {
  packingFingerprint,
  queueOrderFields,
  queueProductIds,
  summarizeQueueOrder,
  type QueueOrder,
} from "../lib/club-order-queue"
import { cashProvider, clubDay } from "../lib/club-dispatch"
import { CLUB_DELIVERY_MODULE } from "../modules/club-delivery"
import type { ClubDeliveryService } from "../modules/club-delivery/service"
import { CLUB_DEMO_MODULE } from "../modules/club-demo"
import type { ClubDemoService } from "../modules/club-demo/service"
import { executeDemoTick } from "../modules/club-demo/execute-tick"
import { demoRoles } from "../modules/club-demo/scenario"
import { loadDemoRuntime } from "../modules/club-demo/runtime-config"
import { requestAsDemoActor } from "../modules/club-demo/actor-request"

export default async function runClubDemo(container: MedusaContainer) {
  const runtime = loadDemoRuntime()
  if (!runtime) return
  const provider = process.env.CLUB_DEMO_POLICY ?? "qwen"
  const chooseAction = provider === "codex" ? chooseWithCodex
    : provider === "qwen" ? chooseWithQwen : undefined
  const service = container.resolve<ClubDemoService>(CLUB_DEMO_MODULE)
  const delivery = container.resolve<ClubDeliveryService>(CLUB_DELIVERY_MODULE)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const locking = container.resolve<ILockingModule>(Modules.LOCKING)
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)

  await locking.execute("club-demo-worker", async () => {
    const bound = await service.listDemoRuns({
      group_key: runtime.groups.map(({ key }) => key),
    })
    const claims = new Map(bound.map((run) => [run.group_key, run]))
    const unbound = await service.listDemoRuns(
      { group_key: null },
      {
        take: runtime.groups.length,
        order: { created_at: "ASC" },
      },
    )

    for (const group of runtime.groups) {
      const run = claims.get(group.key) ?? unbound.shift()
      if (!run) continue
      try {
        if (!run.group_key)
          await service.updateDemoRuns({ id: run.id, group_key: group.key })
        const memberId = group.actors.member.id
        let orderId = run.order_id
        if (!orderId && run.human_role === "member") {
          // The synthetic member identity is reserved for this run.
          const {
            data: [order],
          } = await query.graph({
            entity: "order",
            fields: ["id"],
            filters: {
              customer_id: memberId,
              created_at: { $gte: run.created_at },
            },
            pagination: { take: 1, order: { created_at: "ASC" } },
          })
          if (!order) continue
          orderId = order.id
          await service.updateDemoRuns({ id: run.id, order_id: orderId })
        }

        const {
          data: [record],
        } = orderId
          ? await query.graph({
              entity: "order",
              fields: [
                ...queueOrderFields,
                "payment_collections.payments.provider_id",
              ],
              filters: { id: orderId, customer_id: memberId },
            })
          : { data: [] }
        if (orderId && (!record || record.status !== "pending")) continue

        const order = record as unknown as QueueOrder | undefined
        const ids = order ? queueProductIds([order]) : []
        const { data: products } = ids.length
          ? await query.graph({
              entity: "product",
              fields: ["id", "metadata"],
              filters: { id: ids },
            })
          : { data: [] }
        const summary =
          order &&
          summarizeQueueOrder(
            order,
            new Map(products.map((product) => [product.id, product])),
          )
        const [job] = orderId
          ? await delivery.listDeliveryJobs({ order_id: orderId })
          : []
        if (job && ["delivered", "returned"].includes(job.status)) continue
        if (job?.rider_id && job.rider_id !== group.actors.rider.id) continue

        const actors = Object.fromEntries(
          demoRoles
            .filter((role) => role !== run.human_role)
            .map((role) => [
              role,
              requestAsDemoActor(runtime, group.actors[role]),
            ]),
        )
        if (job?.status === "awaiting_rider" && run.human_role !== "rider") {
          const rider = group.actors.rider
          const [shift] = await delivery.listRiderShifts({
            rider_day: `${rider.id}:${clubDay(new Date())}`,
          })
          if (!shift?.started_at) {
            await requestAsDemoActor(
              runtime,
              rider,
            )({
              method: "POST",
              path: "/admin/club-delivery",
              body: { action: "start_shift" },
            })
          }
        }

        const result = await executeDemoTick({
          actors,
          chooseAction,
          load: async () => ({
            humanRole: run.human_role,
            scenario: run.scenario,
            order:
              order && summary
                ? {
                    id: order.id,
                    groups: summary.groups.filter(
                      (group) => group.items.length > 0,
                    ),
                    packingFingerprint:
                      summary.ready_for_packing &&
                      job?.packed_fingerprint !== packingFingerprint(summary)
                        ? packingFingerprint(summary)
                        : undefined,
                    delivery: job
                      ? {
                          id: job.id,
                          status: job.status,
                          cashDue:
                            !job.cash_collected_at &&
                            !!record?.payment_collections?.some((collection) =>
                              collection?.payments?.some(
                                (payment) =>
                                  payment?.provider_id === cashProvider,
                              ),
                            ),
                        }
                      : undefined,
                  }
                : undefined,
          }),
          prepareMemberCart: async (payment) => {
            if (run.cart_id) return run.cart_id
            const fixture = runtime.cart
            const { result: cart } = await createCartWorkflow(container).run({
              input: {
                customer_id: memberId,
                region_id: fixture.region_id,
                sales_channel_id: fixture.sales_channel_id,
                items: fixture.items,
                shipping_address: fixture.address,
                billing_address: fixture.address,
                ...(fixture.delivery_pin
                  ? {
                      metadata: { club_delivery_pin: fixture.delivery_pin },
                    }
                  : {}),
              },
            })
            await addShippingMethodToCartWorkflow(container).run({
              input: {
                cart_id: cart.id,
                options: [{ id: fixture.shipping_option_id }],
              },
            })
            const { result: collection } =
              await createPaymentCollectionForCartWorkflow(container).run({
                input: { cart_id: cart.id },
              })
            await createPaymentSessionsWorkflow(container).run({
              input: {
                payment_collection_id: collection.id,
                provider_id:
                  payment === "cash" ? cashProvider : "pp_system_default",
              },
            })
            await service.updateDemoRuns({ id: run.id, cart_id: cart.id })
            return cart.id
          },
        })
        if (result.status === "acted") {
          if (result.decisionSource === "model") {
            logger.info(
              `${provider} selected ${result.action.action} for ${result.action.role} in demo run ${run.id}.`,
            )
          }
          const checkout = result.response as { order?: { id?: string } } | null
          const created =
            result.action.action === "place_order"
              ? checkout?.order?.id
              : undefined
          await service.updateDemoRuns({
            id: run.id,
            last_action: result.action.action,
            ...(created ? { order_id: created } : {}),
          })
        }
      } catch {
        logger.warn(
          `Demo run ${run.id} could not advance. Check its actor credentials and trial data.`,
        )
      }
    }
  })
}

export const config = { name: "club-demo", schedule: "*/15 * * * * *" }
