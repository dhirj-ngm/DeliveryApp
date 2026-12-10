import { defineRouteConfig } from "@medusajs/admin-sdk"
import {
  Badge,
  Button,
  Container,
  Heading,
  Input,
  Label,
  Text,
} from "@medusajs/ui"
import { useState, type FormEvent } from "react"

type Product = {
  id: string
  title: string
  status: string
  metadata: { department?: string } | null
}

type StockLevel = {
  location_id: string
  stocked_quantity: number
  reserved_quantity: number
  available_quantity: number
}

type StockItem = {
  id: string
  sku: string | null
  title: string | null
  location_levels: StockLevel[]
}

async function request<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(
    `/admin/${path}`,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : undefined,
  )
  const result = await response.json()
  if (!response.ok) throw new Error(result.message ?? "The request failed.")
  return result
}

const message = (error: unknown) =>
  error instanceof Error ? error.message : "The request failed."

const StockEditor = ({
  item,
  level,
  location,
  onUpdate,
}: {
  item: StockItem
  level: StockLevel
  location: string
  onUpdate: (item: StockItem) => void
}) => {
  const [stock, setStock] = useState(String(level.stocked_quantity))
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState("")

  async function save(event: FormEvent) {
    event.preventDefault()
    const quantity = Number(stock)
    if (
      !stock.trim() ||
      !Number.isSafeInteger(quantity) ||
      quantity < level.reserved_quantity
    )
      return

    setSaving(true)
    setFeedback("")
    try {
      const { inventory_item: updated } = await request<{
        inventory_item: StockItem
      }>(
        `inventory-items/${encodeURIComponent(item.id)}/location-levels/${encodeURIComponent(level.location_id)}`,
        { stocked_quantity: quantity },
      )
      onUpdate(updated)
      setFeedback("Stock updated.")
    } catch (error) {
      setFeedback(message(error))
    } finally {
      setSaving(false)
    }
  }

  const id = `stock-${item.id}-${level.location_id}`
  return (
    <form onSubmit={save} className="flex flex-col gap-2">
      <Text weight="plus">{location}</Text>
      <Text size="small" className="text-ui-fg-subtle">
        {level.available_quantity} available · {level.reserved_quantity}{" "}
        reserved
      </Text>
      <Label htmlFor={id}>Units on hand</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          type="number"
          min={level.reserved_quantity}
          step={1}
          value={stock}
          onChange={(event) => setStock(event.target.value)}
          required
        />
        <Button
          type="submit"
          size="small"
          isLoading={saving}
          disabled={saving || Number(stock) === level.stocked_quantity}
        >
          Save stock
        </Button>
      </div>
      {feedback && (
        <Text role="status" size="small">
          {feedback}
        </Text>
      )}
    </form>
  )
}

const InventoryDesk = () => {
  const [view, setView] = useState<"products" | "stock">("products")
  const [search, setSearch] = useState("")
  const [products, setProducts] = useState<Product[]>([])
  const [items, setItems] = useState<StockItem[]>([])
  const [locations, setLocations] = useState<Record<string, string>>({})
  const [count, setCount] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  function choose(next: typeof view) {
    setView(next)
    setSearch("")
    setCount(null)
    setProducts([])
    setItems([])
    setError("")
  }

  async function find(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError("")
    setCount(null)
    setProducts([])
    setItems([])
    const query = new URLSearchParams({ q: search.trim(), limit: "20" })
    try {
      if (view === "products") {
        query.set("fields", "id,title,status,metadata")
        const result = await request<{ products: Product[]; count: number }>(
          `products?${query}`,
        )
        setProducts(result.products)
        setCount(result.count)
      } else {
        const result = await request<{
          inventory_items: StockItem[]
          count: number
        }>(`inventory-items?${query}`)
        const locationIds = [
          ...new Set(
            result.inventory_items.flatMap((item) =>
              (item.location_levels ?? []).map((level) => level.location_id),
            ),
          ),
        ]
        const names = await Promise.all(
          locationIds.map(async (id) => {
            const { stock_location: location } = await request<{
              stock_location: { name: string }
            }>(`stock-locations/${encodeURIComponent(id)}?fields=name`)
            return [id, location.name] as const
          }),
        )
        setLocations(Object.fromEntries(names))
        setItems(result.inventory_items)
        setCount(result.count)
      }
    } catch (cause) {
      setError(message(cause))
    } finally {
      setBusy(false)
    }
  }

  async function toggle(product: Product) {
    setBusy(true)
    setError("")
    try {
      const { product: updated } = await request<{ product: Product }>(
        `products/${encodeURIComponent(product.id)}?fields=id,title,status,metadata`,
        { status: product.status === "published" ? "draft" : "published" },
      )
      setProducts((current) =>
        current.map((entry) => (entry.id === updated.id ? updated : entry)),
      )
    } catch (cause) {
      setError(message(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Container className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Heading>Inventory Desk</Heading>
          <a
            className="text-ui-fg-interactive hover:underline"
            href="/app/products"
          >
            Manage listings
          </a>
        </div>
        <div className="flex gap-2" role="group" aria-label="Inventory view">
          {(["products", "stock"] as const).map((tab) => (
            <Button
              key={tab}
              disabled={busy}
              aria-pressed={view === tab}
              variant={view === tab ? "primary" : "secondary"}
              onClick={() => choose(tab)}
            >
              {tab === "products"
                ? "Products and availability"
                : "Stock counts"}
            </Button>
          ))}
        </div>
        <form onSubmit={find} className="flex flex-col gap-2">
          <Label htmlFor="inventory-search">
            {view === "products"
              ? "Find a product"
              : "Find an inventory item by name or SKU"}
          </Label>
          <div className="flex gap-2">
            <Input
              id="inventory-search"
              value={search}
              type="search"
              onChange={(event) => setSearch(event.target.value)}
              required
            />
            <Button type="submit" disabled={busy || !search.trim()}>
              Search
            </Button>
          </div>
        </form>
        {busy && <Text role="status">Updating inventory desk…</Text>}
        {error && (
          <Text role="alert" className="text-ui-fg-error">
            {error}
          </Text>
        )}
        {count === 0 && <Text>No items matched your search.</Text>}
        {count !== null && count > 20 && (
          <Text>
            Showing the first 20 matches. Narrow your search to see others.
          </Text>
        )}
      </Container>
      {products.map((product) => (
        <Container
          key={product.id}
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <div>
            <Heading level="h2">
              <a
                className="hover:underline"
                href={`/app/products/${encodeURIComponent(product.id)}`}
              >
                {product.title}
              </a>
            </Heading>
            <Text size="small" className="text-ui-fg-subtle">
              {product.metadata?.department === "groceries"
                ? "Groceries"
                : product.metadata?.department === "kitchen"
                  ? "Kitchen"
                  : "Department unassigned"}
            </Text>
          </div>
          <div className="flex items-center gap-2">
            <Badge color={product.status === "published" ? "green" : "grey"}>
              {product.status}
            </Badge>
            {["published", "draft"].includes(product.status) && (
              <Button
                variant="secondary"
                size="small"
                disabled={
                  busy ||
                  (product.status === "draft" &&
                    !["groceries", "kitchen"].includes(
                      product.metadata?.department ?? "",
                    ))
                }
                onClick={() => void toggle(product)}
              >
                {product.status === "published" ? "Unpublish" : "Publish"}
              </Button>
            )}
          </div>
        </Container>
      ))}
      {items.map((item) => (
        <Container key={item.id} className="flex flex-col gap-3">
          <Heading level="h2">
            {item.title || item.sku || "Inventory item"}
          </Heading>
          {item.sku && item.sku !== item.title && (
            <Text size="small">{item.sku}</Text>
          )}
          {!item.location_levels?.length && (
            <Text>No stock location has been configured.</Text>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            {item.location_levels?.map((level) => (
              <StockEditor
                key={level.location_id}
                item={item}
                level={level}
                location={locations[level.location_id] ?? level.location_id}
                onUpdate={(updated) =>
                  setItems((current) =>
                    current.map((entry) =>
                      entry.id === updated.id ? updated : entry,
                    ),
                  )
                }
              />
            ))}
          </div>
        </Container>
      ))}
    </div>
  )
}

export const config = defineRouteConfig({
  label: "Inventory Desk",
  nested: "/inventory",
})

export default InventoryDesk
