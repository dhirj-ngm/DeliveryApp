import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import type { MedusaContainer } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  Modules,
  ProductStatus,
} from "@medusajs/framework/utils"
import {
  addShippingMethodToCartWorkflow,
  beginOrderEditOrderWorkflow,
  capturePaymentWorkflow,
  completeCartWorkflow,
  confirmOrderEditRequestWorkflow,
  createCartWorkflow,
  createCustomersWorkflow,
  createInventoryLevelsWorkflow,
  createOrderFulfillmentWorkflow,
  createPaymentCollectionForCartWorkflow,
  createPaymentSessionsWorkflow,
  createProductsWorkflow,
  createShippingOptionsWorkflow,
  getOrderDetailWorkflow,
  orderEditAddNewItemWorkflow,
  orderEditUpdateItemQuantityWorkflow,
  refundPaymentWorkflow,
  requestOrderEditRequestWorkflow,
} from "@medusajs/medusa/core-flows"

type FixtureCase = {
  id: string
  items: Record<string, number>
}

type Fixture = {
  fixture: string
  currency: string
  country: string
  deliveryFee: number
  taxForTrial: number
  products: {
    sku: string
    title: string
    department: string
    unitPrice: number
    openingStock: number
  }[]
  cases: [
    FixtureCase & { expectedOrderTotal: number },
    FixtureCase & {
      replace: { from: string; to: string }
      expectedOriginalTotal: number
      expectedRevisedTotal: number
      expectedPrepaidRefund: number
    },
  ]
}

export default async function runCommerceTrial({
  container,
}: {
  container: MedusaContainer
}) {
  const database = new URL(process.env.DATABASE_URL ?? "")
  assert.equal(
    database.hostname,
    "127.0.0.1",
    "Use the disposable trial database",
  )
  assert.equal(database.port, "55432", "Use the disposable trial database")
  const fixture: Fixture = JSON.parse(
    readFileSync("../../docs/trials/commerce-fixtures.json", "utf8"),
  )
  const [mixed, replacement] = fixture.cases
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const inventory = container.resolve(Modules.INVENTORY)
  const payments = container.resolve(Modules.PAYMENT)
  const orders = container.resolve(Modules.ORDER)
  const provider = "pp_system_default"
  const report = (stage: string, data: unknown) =>
    console.log(JSON.stringify({ fixture: fixture.fixture, stage, data }))

  const {
    data: [region],
  } = await query.graph({
    entity: "region",
    fields: ["id", "currency_code", "countries.iso_2"],
    filters: { name: "Europe" },
  })
  assert.equal(region?.currency_code, fixture.currency)
  assert(
    region.countries?.some((country) => country?.iso_2 === fixture.country),
  )
  const {
    data: [channel],
  } = await query.graph({
    entity: "sales_channel",
    fields: ["id"],
    filters: { name: "Default Sales Channel" },
  })
  const {
    data: [standard],
  } = await query.graph({
    entity: "shipping_option",
    fields: ["id", "service_zone_id", "shipping_profile_id", "provider_id"],
    filters: { name: "Standard Shipping" },
  })
  const {
    data: [location],
  } = await query.graph({
    entity: "stock_location",
    fields: ["id"],
    filters: { name: "European Warehouse" },
  })
  assert(
    channel && standard && location,
    "The starter shipping and inventory data must be seeded",
  )

  const { data: existing } = await query.graph({
    entity: "product_variant",
    fields: ["id"],
    filters: { sku: fixture.products.map(({ sku }) => sku) },
  })
  assert.equal(
    existing.length,
    0,
    "Use a freshly seeded disposable database for this one-shot trial",
  )
  const { result: products } = await createProductsWorkflow(container).run({
    input: {
      products: fixture.products.map((product) => ({
        title: product.title,
        handle: product.sku.toLowerCase(),
        status: ProductStatus.PUBLISHED,
        shipping_profile_id: standard.shipping_profile_id,
        sales_channels: [{ id: channel.id }],
        metadata: { trial: fixture.fixture, department: product.department },
        options: [{ title: "Size", values: ["Standard"] }],
        variants: [
          {
            title: "Standard",
            sku: product.sku,
            manage_inventory: true,
            options: { Size: "Standard" },
            prices: [
              { currency_code: fixture.currency, amount: product.unitPrice },
            ],
          },
        ],
      })),
    },
  })
  const inventoryIds = new Map<string, string>()
  const variantIds = new Map<string, string>()
  for (const product of products) {
    const [variant] = product.variants
    assert(variant.sku)
    const {
      data: [linked],
    } = await query.graph({
      entity: "product_variant",
      fields: ["id", "inventory_items.inventory_item_id"],
      filters: { id: variant.id },
    })
    const inventoryId = linked.inventory_items?.[0]?.inventory_item_id
    assert(inventoryId, "Tracked variant must have an inventory item")
    inventoryIds.set(variant.sku, inventoryId)
    variantIds.set(variant.sku, variant.id)
  }
  await createInventoryLevelsWorkflow(container).run({
    input: {
      inventory_levels: fixture.products.map(({ sku, openingStock }) => ({
        inventory_item_id: inventoryIds.get(sku)!,
        location_id: location.id,
        stocked_quantity: openingStock,
      })),
    },
  })

  const {
    result: [shipping],
  } = await createShippingOptionsWorkflow(container).run({
    input: [
      {
        name: "Club trial delivery",
        price_type: "flat",
        provider_id: standard.provider_id,
        service_zone_id: standard.service_zone_id,
        shipping_profile_id: standard.shipping_profile_id,
        type: {
          label: "Club trial",
          description: "Synthetic local delivery",
          code: "club-trial",
        },
        prices: [
          { currency_code: fixture.currency, amount: fixture.deliveryFee },
        ],
      },
    ],
  })
  const {
    result: [member],
  } = await createCustomersWorkflow(container).run({
    input: {
      customersData: [
        {
          email: "club-trial-member@example.invalid",
          first_name: "Trial",
          last_name: "Member",
        },
      ],
    },
  })

  async function stock() {
    const levels = await inventory.listInventoryLevels({
      inventory_item_id: [...inventoryIds.values()],
      location_id: location.id,
    })
    return fixture.products.map(({ sku }) => {
      const level = levels.find(
        (entry) => entry.inventory_item_id === inventoryIds.get(sku),
      )
      assert(level)
      const stocked = Number(level.stocked_quantity)
      const reserved = Number(level.reserved_quantity)
      return { sku, stocked, reserved, available: stocked - reserved }
    })
  }

  async function detail(orderId: string) {
    const { result } = await getOrderDetailWorkflow(container).run({
      input: {
        order_id: orderId,
        filters: { customer_id: member.id },
        fields: [
          "id",
          "customer_id",
          "total",
          "tax_total",
          "shipping_total",
          "items.*",
          "payment_collections.payments.id",
        ],
      },
    })
    return result
  }

  async function reservations(order: Awaited<ReturnType<typeof detail>>) {
    return (
      await inventory.listReservationItems({
        line_item_id: order.items!.map(({ id }) => id),
      })
    )
      .map(
        ({ id, inventory_item_id, line_item_id, quantity, location_id }) => ({
          id,
          sku: [...inventoryIds].find(
            ([, value]) => value === inventory_item_id,
          )?.[0],
          lineItemId: line_item_id,
          quantity: Number(quantity),
          locationId: location_id,
        }),
      )
      .sort((left, right) => left.sku!.localeCompare(right.sku!))
  }

  function verifyTotals(
    order: Awaited<ReturnType<typeof detail>>,
    expected: number,
  ) {
    assert.equal(Number(order.total), expected)
    assert.equal(Number(order.tax_total), fixture.taxForTrial)
    assert.equal(Number(order.shipping_total), fixture.deliveryFee)
  }

  function verifyReservations(
    actual: Awaited<ReturnType<typeof reservations>>,
    expected: Record<string, number>,
  ) {
    assert(actual.every((entry) => entry.locationId === location.id))
    assert.equal(actual.length, Object.keys(expected).length)
    assert.deepEqual(
      Object.fromEntries(actual.map(({ sku, quantity }) => [sku, quantity])),
      expected,
    )
  }

  async function checkout(trialCase: FixtureCase, expectedTotal: number) {
    const address = {
      first_name: "Trial",
      last_name: "Member",
      address_1: "Synthetic trial address",
      city: "Copenhagen",
      postal_code: "1000",
      country_code: fixture.country,
    }
    const { result: cart } = await createCartWorkflow(container).run({
      input: {
        region_id: region.id,
        sales_channel_id: channel.id,
        customer_id: member.id,
        shipping_address: address,
        billing_address: address,
        items: Object.entries(trialCase.items).map(([sku, quantity]) => ({
          variant_id: variantIds.get(sku)!,
          quantity,
        })),
      },
    })
    await addShippingMethodToCartWorkflow(container).run({
      input: { cart_id: cart.id, options: [{ id: shipping.id }] },
    })
    const { result: collection } = await createPaymentCollectionForCartWorkflow(
      container,
    ).run({ input: { cart_id: cart.id } })
    await createPaymentSessionsWorkflow(container).run({
      input: { payment_collection_id: collection.id, provider_id: provider },
    })
    const { result: completed } = await completeCartWorkflow(container).run({
      input: { id: cart.id },
    })
    const order = await detail(completed.id)
    const orderReservations = await reservations(order)
    const lines = order.items!.map(
      ({ id, variant_id, quantity, unit_price }) => ({
        id,
        sku: [...variantIds].find(([, value]) => value === variant_id)?.[0],
        quantity: Number(quantity),
        unitPrice: Number(unit_price),
      }),
    )
    report(trialCase.id + ":checkout", {
      cartId: cart.id,
      orderId: order.id,
      total: order.total,
      tax: order.tax_total,
      delivery: order.shipping_total,
      lines,
      reservations: orderReservations,
      stock: await stock(),
    })
    verifyTotals(order, expectedTotal)
    assert.equal(lines.length, Object.keys(trialCase.items).length)
    assert.deepEqual(
      Object.fromEntries(lines.map(({ sku, quantity }) => [sku, quantity])),
      trialCase.items,
    )
    verifyReservations(orderReservations, trialCase.items)
    const [collectionForOrder] = order.payment_collections ?? []
    const [payment] = collectionForOrder?.payments ?? []
    assert(payment, "The system provider must authorize a payment on checkout")
    return { order, paymentId: payment.id }
  }

  const baseline = await stock()
  report("baseline", {
    locationId: location.id,
    salesChannelId: channel.id,
    stock: baseline,
  })
  assert.deepEqual(
    baseline.map(({ stocked, reserved, available }) => [
      stocked,
      reserved,
      available,
    ]),
    fixture.products.map(({ openingStock }) => [openingStock, 0, openingStock]),
  )

  const first = await checkout(mixed, mixed.expectedOrderTotal)
  await capturePaymentWorkflow(container).run({
    input: { payment_id: first.paymentId },
  })
  const { result: fulfillment } = await createOrderFulfillmentWorkflow(
    container,
  ).run({
    input: {
      order_id: first.order.id,
      location_id: location.id,
      items: first.order.items!.map(({ id, quantity }) => ({ id, quantity })),
    },
  })
  const fulfilledStock = await stock()
  const remainingReservations = await reservations(first.order)
  report(mixed.id + ":fulfillment", {
    fulfillmentId: fulfillment.id,
    stock: fulfilledStock,
    reservations: remainingReservations,
  })
  assert.deepEqual(remainingReservations, [])
  assert.deepEqual(
    fulfilledStock,
    baseline.map((row) => ({
      ...row,
      stocked: row.stocked - (mixed.items[row.sku] ?? 0),
      available: row.available - (mixed.items[row.sku] ?? 0),
    })),
  )

  const second = await checkout(replacement, replacement.expectedOriginalTotal)
  const orderId = second.order.id
  await capturePaymentWorkflow(container).run({
    input: { payment_id: second.paymentId },
  })
  const { result: edit } = await beginOrderEditOrderWorkflow(container).run({
    input: { order_id: orderId },
  })
  const removedLine = second.order.items!.find(
    ({ variant_id }) => variant_id === variantIds.get(replacement.replace.from),
  )
  assert(removedLine)
  await orderEditUpdateItemQuantityWorkflow(container).run({
    input: { order_id: orderId, items: [{ id: removedLine.id, quantity: 0 }] },
  })
  await orderEditAddNewItemWorkflow(container).run({
    input: {
      order_id: orderId,
      items: [
        { variant_id: variantIds.get(replacement.replace.to)!, quantity: 1 },
      ],
    },
  })
  const { result: requested } = await requestOrderEditRequestWorkflow(
    container,
  ).run({
    input: { order_id: orderId, no_notification: true },
  })
  report(replacement.id + ":requested", {
    editId: edit.id,
    previewTotal: requested.total,
    stock: await stock(),
  })
  await confirmOrderEditRequestWorkflow(container).run({
    input: { order_id: orderId, confirmed_by: member.id },
  })

  const revised = await detail(orderId)
  const confirmed = await orders.retrieveOrderChange(edit.id)
  const revisedReservations = await reservations(revised)
  const removedReservations = await inventory.listReservationItems({
    line_item_id: removedLine.id,
  })
  const revisedStock = await stock()
  report(replacement.id + ":confirmed", {
    orderId,
    editId: edit.id,
    editStatus: confirmed.status,
    confirmedByOrderMember: confirmed.confirmed_by === member.id,
    total: revised.total,
    tax: revised.tax_total,
    delivery: revised.shipping_total,
    stock: revisedStock,
    reservations: revisedReservations,
    removedReservationCount: removedReservations.length,
  })
  verifyTotals(revised, replacement.expectedRevisedTotal)
  assert.equal(confirmed.confirmed_by, member.id)
  assert.deepEqual(removedReservations, [])
  const revisedItems = { ...replacement.items, [replacement.replace.to]: 1 }
  delete revisedItems[replacement.replace.from]
  verifyReservations(revisedReservations, revisedItems)
  assert.deepEqual(
    revisedStock,
    fulfilledStock.map((row) => ({
      ...row,
      reserved: revisedItems[row.sku] ?? 0,
      available: row.stocked - (revisedItems[row.sku] ?? 0),
    })),
  )

  const beforeRefund = await payments.retrievePayment(second.paymentId, {
    relations: ["captures", "refunds"],
  })
  const sum = (entries: { amount: unknown }[] = []) =>
    entries.reduce((total, entry) => total + Number(entry.amount), 0)
  const captured = sum(beforeRefund.captures)
  const alreadyRefunded = sum(beforeRefund.refunds)
  const refund = captured - alreadyRefunded - Number(revised.total)
  report(replacement.id + ":before-refund", {
    paymentId: second.paymentId,
    provider,
    captured,
    alreadyRefunded,
    refundDue: refund,
  })
  assert.equal(captured, replacement.expectedOriginalTotal)
  assert.equal(alreadyRefunded, 0)
  assert.equal(refund, replacement.expectedPrepaidRefund)
  await refundPaymentWorkflow(container).run({
    input: {
      payment_id: second.paymentId,
      amount: refund,
      idempotency_key: edit.id,
    },
  })
  const afterRefund = await payments.retrievePayment(second.paymentId, {
    relations: ["captures", "refunds"],
  })
  const refunded = sum(afterRefund.refunds)
  const netPaid = sum(afterRefund.captures) - refunded
  report(replacement.id + ":refund", {
    paymentId: second.paymentId,
    provider,
    captured,
    refunded,
    netPaid,
  })
  assert.equal(refunded, replacement.expectedPrepaidRefund)
  assert.equal(netPaid, replacement.expectedRevisedTotal)
}
