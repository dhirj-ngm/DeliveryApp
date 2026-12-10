import { Metadata } from "next"

import Overview from "@modules/account/components/overview"
import { notFound } from "next/navigation"
import { retrieveCustomer } from "@lib/data/customer"
import { listOrders } from "@lib/data/orders"

export const metadata: Metadata = {
  title: "Account",
  description: "Overview of your account activity.",
}

export default async function OverviewTemplate({
  searchParams,
}: {
  searchParams: Promise<{ membership?: string }>
}) {
  const customer = await retrieveCustomer().catch(() => null)
  const orders = (await listOrders().catch(() => null)) || null

  if (!customer) {
    notFound()
  }

  const { membership } = await searchParams
  return (
    <>
      {membership === "required" && (
        <p
          role="status"
          className="mb-5 rounded-md border border-ui-border-base p-4"
        >
          An active club membership is required to shop. Contact the Membership
          Desk to activate or renew access.
        </p>
      )}
      <Overview customer={customer} orders={orders} />
    </>
  )
}
