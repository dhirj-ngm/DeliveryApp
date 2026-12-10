import type { Metadata } from "next"
import Link from "next/link"

export const metadata: Metadata = {
  title: "Club Hypermarket",
  description: "Groceries and freshly prepared food for club members.",
}

export default async function Home({
  params,
}: {
  params: Promise<{ countryCode: string }>
}) {
  const { countryCode } = await params

  return (
    <main className="content-container py-20">
      <div className="max-w-2xl">
        <h1 className="text-5xl font-semibold tracking-tight">
          Club Hypermarket
        </h1>
        <p className="mt-5 text-xl text-ui-fg-subtle">
          Order groceries and freshly prepared food for delivery to your
          address.
        </p>
        <div className="mt-8 flex flex-wrap gap-4">
          <Link
            className="rounded-md bg-ui-bg-interactive px-5 py-3 text-white"
            href={`/${countryCode}/store`}
          >
            Shop the store
          </Link>
          <Link
            className="rounded-md border border-ui-border-base px-5 py-3"
            href={`/${countryCode}/account`}
          >
            Member account
          </Link>
        </div>
      </div>
    </main>
  )
}
