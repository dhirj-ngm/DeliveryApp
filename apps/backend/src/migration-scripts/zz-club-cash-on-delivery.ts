import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { updateRegionsWorkflow } from "@medusajs/medusa/core-flows"

const clubCashProvider = "pp_club-cash_default"

export default async function addClubCashOnDelivery({
  container,
}: {
  container: MedusaContainer
}) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: regions } = await query.graph({
    entity: "region",
    fields: ["id", "payment_providers.id"],
  })

  for (const region of regions) {
    const providers =
      region.payment_providers?.flatMap((provider) =>
        provider?.id ? [provider.id] : [],
      ) ?? []
    if (providers.includes(clubCashProvider)) continue

    await updateRegionsWorkflow(container).run({
      input: {
        selector: { id: region.id },
        update: { payment_providers: [...providers, clubCashProvider] },
      },
    })
  }
}
