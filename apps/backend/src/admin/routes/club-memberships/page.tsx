import { defineRouteConfig } from "@medusajs/admin-sdk"
import {
  Badge,
  Button,
  Container,
  Heading,
  Input,
  Label,
  Text,
  usePrompt,
} from "@medusajs/ui"
import { useState, type FormEvent } from "react"

type Customer = {
  id: string
  email: string
  first_name: string | null
  last_name: string | null
}

type Membership = {
  membership_number: string
  cardholder_name: string
  expires_at: string
  status: "pending" | "approved" | "suspended"
}

const nameOf = (customer: Customer) =>
  [customer.first_name, customer.last_name].filter(Boolean).join(" ")

async function adminRequest<T>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  const response = await fetch(path, { credentials: "same-origin", ...options })
  if (!response.ok) {
    const error = await response.json().catch(() => null)
    throw new Error(error?.message ?? "The request failed. Try again.")
  }
  return response.json()
}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : "The request failed. Try again."

const MembershipForm = ({
  customer,
  initialMembership,
}: {
  customer: Customer
  initialMembership: Membership | null
}) => {
  const [membership, setMembership] = useState(initialMembership)
  const [number, setNumber] = useState(
    initialMembership?.membership_number ?? "",
  )
  const [name, setName] = useState(
    initialMembership?.cardholder_name ?? nameOf(customer),
  )
  const [expiry, setExpiry] = useState(
    initialMembership?.expires_at.slice(0, 10) ?? "",
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const prompt = usePrompt()
  const status =
    membership?.status === "approved"
      ? Date.parse(membership.expires_at) <= Date.now()
        ? "Expired"
        : "Active"
      : membership?.status === "suspended"
        ? "Suspended"
        : membership?.status === "pending"
          ? "Pending"
          : "No membership"

  async function save(action: "approved" | "suspended") {
    if (
      action === "suspended" &&
      (!membership ||
        !(await prompt({
          title: "Suspend membership?",
          description:
            "The member can still view existing orders. New checkouts will be blocked.",
          confirmText: "Suspend",
        })))
    )
      return

    setSaving(true)
    setError("")
    setNotice("")
    try {
      const expiresAt =
        action === "suspended" && membership
          ? membership.expires_at
          : new Date(`${expiry}T00:00:00Z`).toISOString()
      const { membership: updated } = await adminRequest<{
        membership: Membership
      }>("/admin/club-memberships", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: customer.id,
          membership_number: membership?.membership_number ?? number,
          cardholder_name:
            action === "suspended" && membership
              ? membership.cardholder_name
              : name,
          expires_at: expiresAt,
          status: action,
        }),
      })
      setMembership(updated)
      setNumber(updated.membership_number)
      setName(updated.cardholder_name)
      setExpiry(updated.expires_at.slice(0, 10))
      setNotice(
        action === "suspended"
          ? "Membership suspended."
          : "Membership approved.",
      )
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Container className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Heading level="h2">{nameOf(customer) || customer.email}</Heading>
          {nameOf(customer) && <Text size="small">{customer.email}</Text>}
        </div>
        <Badge color={status === "Active" ? "green" : "grey"}>{status}</Badge>
      </div>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          void save("approved")
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="membership-number">Membership number</Label>
          <Input
            id="membership-number"
            value={number}
            maxLength={80}
            required
            readOnly={Boolean(membership)}
            onChange={(event) => setNumber(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="cardholder-name">Cardholder name</Label>
          <Input
            id="cardholder-name"
            value={name}
            maxLength={160}
            required
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="membership-expiry">Expiry date (UTC)</Label>
          <Input
            id="membership-expiry"
            type="date"
            value={expiry}
            required
            aria-describedby="membership-expiry-hint"
            onChange={(event) => setExpiry(event.target.value)}
          />
          <Text
            id="membership-expiry-hint"
            size="small"
            className="text-ui-fg-subtle"
          >
            Access ends at the start of this date.
          </Text>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" isLoading={saving} disabled={saving}>
            {status === "Active" ? "Update membership" : "Approve membership"}
          </Button>
          {membership && membership.status !== "suspended" && (
            <Button
              type="button"
              variant="danger"
              disabled={saving}
              onClick={() => void save("suspended")}
            >
              Suspend
            </Button>
          )}
        </div>
        {error && (
          <Text role="alert" className="text-ui-fg-error">
            {error}
          </Text>
        )}
        {notice && <Text role="status">{notice}</Text>}
      </form>
    </Container>
  )
}

const MembershipDesk = () => {
  const [search, setSearch] = useState("")
  const [customers, setCustomers] = useState<Customer[]>([])
  const [selection, setSelection] = useState<{
    customer: Customer
    membership: Membership | null
  } | null>(null)
  const [busy, setBusy] = useState(false)
  const [searched, setSearched] = useState(false)
  const [error, setError] = useState("")

  async function findCustomers(event: FormEvent) {
    event.preventDefault()
    if (!search.trim()) return
    setBusy(true)
    setError("")
    setSearched(false)
    setCustomers([])
    setSelection(null)
    try {
      const query = new URLSearchParams({
        q: search.trim(),
        has_account: "true",
        limit: "15",
        fields: "id,email,first_name,last_name",
      })
      const result = await adminRequest<{ customers: Customer[] }>(
        `/admin/customers?${query}`,
      )
      setCustomers(result.customers)
      setSearched(true)
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setBusy(false)
    }
  }

  async function selectCustomer(customer: Customer) {
    setBusy(true)
    setSelection(null)
    setError("")
    try {
      const result = await adminRequest<{ membership: Membership | null }>(
        `/admin/club-memberships?customer_id=${encodeURIComponent(customer.id)}`,
      )
      setSelection({ customer, membership: result.membership })
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Container className="flex min-w-0 flex-col gap-4">
        <Heading>Membership Desk</Heading>
        <form className="flex flex-col gap-2" onSubmit={findCustomers}>
          <Label htmlFor="customer-search">Find a registered customer</Label>
          <div className="flex gap-2">
            <Input
              id="customer-search"
              type="search"
              placeholder="Name or email"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              required
            />
            <Button type="submit" disabled={busy || !search.trim()}>
              Search
            </Button>
          </div>
        </form>
        {busy && <Text role="status">Loading…</Text>}
        {error && (
          <Text role="alert" className="text-ui-fg-error">
            {error}
          </Text>
        )}
        {searched && !customers.length && (
          <Text>No registered customers found.</Text>
        )}
        {customers.length > 0 && (
          <ul className="flex flex-col gap-2">
            {customers.map((customer) => (
              <li key={customer.id}>
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={selection?.customer.id === customer.id}
                  onClick={() => void selectCustomer(customer)}
                  className="w-full break-all rounded-md border border-ui-border-base p-3 text-left hover:bg-ui-bg-base-hover aria-pressed:bg-ui-bg-highlight"
                >
                  <Text weight="plus">
                    {nameOf(customer) || customer.email}
                  </Text>
                  {nameOf(customer) && (
                    <Text size="small">{customer.email}</Text>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Container>
      {selection && (
        <MembershipForm
          key={selection.customer.id}
          customer={selection.customer}
          initialMembership={selection.membership}
        />
      )}
    </div>
  )
}

export const config = defineRouteConfig({
  label: "Membership Desk",
  nested: "/customers",
})

export default MembershipDesk
