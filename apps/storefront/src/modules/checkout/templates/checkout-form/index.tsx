import DeliveryPin from "@modules/checkout/components/delivery-pin"
import { getDeliveryEstimate } from "@lib/data/delivery"
import { listCartShippingMethods } from "@lib/data/fulfillment"
import { listCartPaymentMethods } from "@lib/data/payment"
import { HttpTypes } from "@medusajs/types"
import Addresses from "@modules/checkout/components/addresses"
import Payment from "@modules/checkout/components/payment"
import Review from "@modules/checkout/components/review"
import Shipping from "@modules/checkout/components/shipping"

export default async function CheckoutForm({
  cart,
  customer,
}: {
  cart: HttpTypes.StoreCart | null
  customer: HttpTypes.StoreCustomer | null
}) {
  if (!cart) {
    return null
  }

  const shippingMethods = await listCartShippingMethods(cart.id)
  const paymentMethods = await listCartPaymentMethods(cart.region?.id ?? "")
  const storedPin = cart.metadata?.club_delivery_pin
  const pin =
    Array.isArray(storedPin) &&
    storedPin.length === 2 &&
    storedPin.every((value) => typeof value === "number")
      ? (storedPin as [number, number])
      : undefined
  const baseEstimate = await getDeliveryEstimate()
  const estimate = (pin && (await getDeliveryEstimate(pin))) || baseEstimate

  if (!shippingMethods || !paymentMethods) {
    return null
  }

  return (
    <div className="w-full grid grid-cols-1 gap-y-8">
      {estimate && (
        <section className="rounded-md border border-ui-border-base p-4">
          <p className="font-semibold">
            Estimated delivery in {estimate.minutes} minutes
          </p>
          {estimate.longer_than_target && (
            <p>Delivery is taking longer than usual.</p>
          )}
        </section>
      )}
      <Addresses cart={cart} customer={customer} />
      {baseEstimate?.locality_configured &&
        cart.shipping_address?.address_1 && (
          <DeliveryPin key={pin?.join(",") ?? "no-pin"} pin={pin} />
        )}

      <Shipping cart={cart} availableShippingMethods={shippingMethods} />

      <Payment cart={cart} availablePaymentMethods={paymentMethods} />

      <Review cart={cart} />
    </div>
  )
}
