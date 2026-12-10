import { defineWidgetConfig } from "@medusajs/admin-sdk"
import type { AdminProduct, DetailWidgetProps } from "@medusajs/framework/types"
import {
  Badge,
  Button,
  Container,
  Heading,
  Label,
  Select,
  Text,
} from "@medusajs/ui"
import { useState, type FormEvent } from "react"
import { departments, type Department } from "../../lib/club-order-queue"

const titles = { groceries: "Groceries", kitchen: "Kitchen" }

function assignedDepartment(product: AdminProduct) {
  return departments.find(
    (department) => product.metadata?.department === department,
  )
}

const DepartmentForm = ({ product }: { product: AdminProduct }) => {
  const [saved, setSaved] = useState(assignedDepartment(product))
  const [selected, setSelected] = useState<Department | undefined>(saved)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  async function assign(event: FormEvent) {
    event.preventDefault()
    if (!selected || selected === saved || saving) return
    setSaving(true)
    setError("")
    setNotice("")

    try {
      const response = await fetch(
        `/admin/products/${encodeURIComponent(product.id)}?fields=id,metadata`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ metadata: { department: selected } }),
        },
      )
      if (!response.ok) {
        const details = await response.json().catch(() => null)
        throw new Error(details?.message ?? "Could not save the department.")
      }
      const result: { product: AdminProduct } = await response.json()
      const department = assignedDepartment(result.product)
      if (department !== selected)
        throw new Error("The new department could not be confirmed.")
      setSaved(department)
      setNotice(`Assigned to ${titles[department]}.`)
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not save the department.",
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading level="h2">Store department</Heading>
        <Badge color={saved ? "green" : "grey"}>
          {saved ? titles[saved] : "Unassigned"}
        </Badge>
      </div>
      <form className="flex flex-col gap-3" onSubmit={assign}>
        <div className="flex flex-col gap-2">
          <Label htmlFor="product-department">Preparation queue</Label>
          <Select
            value={selected}
            onValueChange={(value) => {
              setSelected(
                departments.find((department) => department === value),
              )
              setNotice("")
              setError("")
            }}
            disabled={saving}
          >
            <Select.Trigger id="product-department">
              <Select.Value placeholder="Choose a department" />
            </Select.Trigger>
            <Select.Content>
              {departments.map((department) => (
                <Select.Item key={department} value={department}>
                  {titles[department]}
                </Select.Item>
              ))}
            </Select.Content>
          </Select>
        </div>
        <Text size="small" className="text-ui-fg-subtle">
          Changing the department also moves this product on open orders.
        </Text>
        <div>
          <Button
            type="submit"
            isLoading={saving}
            disabled={!selected || selected === saved || saving}
          >
            Save department
          </Button>
        </div>
        {notice && <Text role="status">{notice}</Text>}
        {error && (
          <Text role="alert" className="text-ui-fg-error">
            {error}
          </Text>
        )}
      </form>
    </Container>
  )
}

const ProductDepartmentWidget = ({ data }: DetailWidgetProps<AdminProduct>) => (
  <DepartmentForm key={data.id} product={data} />
)

export const config = defineWidgetConfig({
  zone: "product.details",
  id: "club-product-department",
})

export default ProductDepartmentWidget
