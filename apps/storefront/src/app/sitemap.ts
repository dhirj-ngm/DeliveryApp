import { listRegions } from "@lib/data/regions"
import { getSiteOrigin, listCountryCodes } from "@lib/util/site"
import type { MetadataRoute } from "next"

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [origin, regions] = await Promise.all([getSiteOrigin(), listRegions()])
  return listCountryCodes(regions).map((countryCode) => ({
    url: `${origin}/${countryCode}`,
  }))
}
