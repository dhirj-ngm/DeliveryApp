"use client"

import type { SearchClient } from "instantsearch.js"
import {
  Configure,
  InstantSearch,
  useRefinementList,
} from "react-instantsearch"

import { PRODUCT_INDEX_NAME, searchClient } from "@lib/search-client"
import StoreHits from "@modules/store/components/store-hits"
import StoreRefinements from "@modules/store/components/store-refinements"
import StoreSearchBox from "@modules/store/components/store-search-box"

const PRODUCT_LIMIT = 12

const Departments = () => {
  const { items, refine } = useRefinementList({
    attribute: "department",
    limit: 2,
  })
  return (
    <div
      className="mb-5 flex flex-wrap gap-2"
      role="group"
      aria-label="Department"
    >
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          aria-pressed={item.isRefined}
          className="rounded-md border border-ui-border-base px-3 py-2 aria-pressed:bg-ui-bg-highlight"
          onClick={() => refine(item.value)}
        >
          {item.value === "groceries" ? "Groceries" : "Prepared Food"}
        </button>
      ))}
    </div>
  )
}

const StoreTemplate = ({ currencyCode }: { currencyCode: string }) => {
  return (
    <div className="py-6 content-container" data-testid="category-container">
      <div className="mb-8 text-2xl-semi">
        <h1 data-testid="store-page-title">All products</h1>
      </div>

      <div className="flex flex-col small:flex-row small:items-start">
        <InstantSearch
          indexName={PRODUCT_INDEX_NAME}
          searchClient={searchClient as unknown as SearchClient}
          routing
          future={{ preserveSharedStateOnUnmount: true }}
        >
          <Configure hitsPerPage={PRODUCT_LIMIT} />
          <StoreRefinements currencyCode={currencyCode} />
          <div className="w-full min-w-0">
            <Departments />
            <StoreSearchBox />
            <StoreHits
              hitsPerPage={PRODUCT_LIMIT}
              currencyCode={currencyCode}
            />
          </div>
        </InstantSearch>
      </div>
    </div>
  )
}

export default StoreTemplate
