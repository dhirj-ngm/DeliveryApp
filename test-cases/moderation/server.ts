import { createServer } from "node:http"
import { readFileSync } from "node:fs"
import { chooseWithCodex } from "../../apps/backend/src/lib/simulation/codex.ts"
import { act, advance, start, view, type Seat, type World } from "./moderation.ts"

const html = readFileSync(new URL("./index.html", import.meta.url))
const port = Number(process.env.SIM_PORT || 4318)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid SIM_PORT.")
const host = "127.0.0.1"
const origin = "http://" + host + ":" + port
const policy = process.env.SIM_POLICY === "codex" ? chooseWithCodex : undefined
let world: World | undefined
let busy = false

export const server = createServer(async (req, res) => {
  function reply(status: number, payload: unknown) {
    res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" })
    res.end(JSON.stringify(payload))
  }
  if (req.headers.host !== host + ":" + port) return reply(403, { error: "Use the displayed loopback URL." })
  if (req.method === "GET" && req.url === "/") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" })
    return res.end(html)
  }
  if (req.method === "GET" && req.url === "/state")
    return reply(200, { world: world ? view(world) : null, policy: policy ? "codex" : "rules" })
  if (req.method !== "POST" || !["/start", "/action", "/advance"].includes(req.url ?? ""))
    return reply(404, { error: "Not found." })
  if (req.headers.origin !== origin || req.headers["content-type"] !== "application/json")
    return reply(403, { error: "Use the local simulator page." })
  if (busy) return reply(409, { error: "An action is already in progress." })
  busy = true
  try {
    let raw = ""
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > 1024) return reply(413, { error: "Request too large." })
    }
    const body = JSON.parse(raw || "{}")
    if (req.url === "/start") world = start(body.seat as Seat)
    else if (!world) throw new Error("Start a run first.")
    else if (req.url === "/action") act(world, body)
    else await advance(world, policy)
    reply(200, { world: view(world!), policy: policy ? "codex" : "rules" })
  } catch (error) {
    reply(400, { error: error instanceof Error ? error.message : "Could not complete action." })
  } finally {
    busy = false
  }
})
server.listen(port, host, () => console.log("Moderation Lab: " + origin))
