import { getRequestOrigin } from "@lib/util/site"

export function GET(request: Request) {
  return new Response(
    `# Club Hypermarket\n\nMembers can sign in from ${getRequestOrigin(request)} to browse and order.\n`,
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  )
}
