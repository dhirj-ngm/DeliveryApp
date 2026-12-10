import { sdk } from "@lib/config"
import { HttpTypes } from "@medusajs/types"
import { getAuthHeaders } from "./cookies"

export const listCategories = async (query?: Record<string, unknown>) => {
  const headers = await getAuthHeaders()

  if (!headers.authorization) return []

  const limit = query?.limit || 100

  return sdk.client
    .fetch<{ product_categories: HttpTypes.StoreProductCategory[] }>(
      "/store/product-categories",
      {
        query: {
          fields:
            "*category_children, *products, *parent_category, *parent_category.parent_category",
          limit,
          ...query,
        },
        headers,
        cache: "no-store",
      },
    )
    .then(({ product_categories }) => product_categories)
    .catch((error) => {
      if (error.status === 401 || error.status === 403) return []
      throw error
    })
}

export const getCategoryByHandle = async (categoryHandle: string[]) => {
  const handle = `${categoryHandle.join("/")}`

  const headers = await getAuthHeaders()

  return sdk.client
    .fetch<HttpTypes.StoreProductCategoryListResponse>(
      `/store/product-categories`,
      {
        query: {
          fields: "*category_children, *products",
          handle,
        },
        headers,
        cache: "no-store",
      },
    )
    .then(({ product_categories }) => product_categories[0])
}
