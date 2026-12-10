"use server"

import { sdk } from "@lib/config"
import { HttpTypes } from "@medusajs/types"
import { getAuthHeaders } from "./cookies"

export const retrieveCollection = async (id: string) => {
  const headers = await getAuthHeaders()

  return await sdk.client
    .fetch<{ collection: HttpTypes.StoreCollection }>(
      `/store/collections/${id}`,
      {
        headers,
        cache: "no-store",
      },
    )
    .then(({ collection }) => collection)
}

export const listCollections = async (
  queryParams: Record<string, string> = {},
): Promise<{ collections: HttpTypes.StoreCollection[]; count: number }> => {
  const headers = await getAuthHeaders()

  if (!headers.authorization) return { collections: [], count: 0 }

  queryParams.limit = queryParams.limit || "100"
  queryParams.offset = queryParams.offset || "0"

  return await sdk.client
    .fetch<{ collections: HttpTypes.StoreCollection[]; count: number }>(
      "/store/collections",
      {
        query: queryParams,
        headers,
        cache: "no-store",
      },
    )
    .then(({ collections }) => ({ collections, count: collections.length }))
    .catch((error) => {
      if (error.status === 401 || error.status === 403)
        return { collections: [], count: 0 }
      throw error
    })
}

export const getCollectionByHandle = async (
  handle: string,
): Promise<HttpTypes.StoreCollection | null> => {
  const headers = await getAuthHeaders()

  return await sdk.client
    .fetch<HttpTypes.StoreCollectionListResponse>(`/store/collections`, {
      query: { handle, fields: "*products" },
      headers,
      cache: "no-store",
    })
    .then(({ collections }) => collections[0] || null)
}
