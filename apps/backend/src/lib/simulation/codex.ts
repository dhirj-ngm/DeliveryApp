import { execFile } from "node:child_process"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"
import type { RoleAction } from "./coordinator"

const run = promisify(execFile)
const schema = {
  type: "object",
  properties: { index: { type: "integer" } },
  required: ["index"],
  additionalProperties: false,
}

export async function chooseWithCodex(
  candidates: readonly RoleAction[],
  context: string,
  invoke: (prompt: string) => Promise<string> = invokeCodex,
): Promise<number | undefined> {
  if (candidates.length < 2) return
  try {
    const response = await invoke(
      "Choose one eligible action for a fictional workflow simulation. " +
      "Choose a pending action that unblocks the next role; otherwise prefer the earliest listed action. " +
      "Do not call tools, change files, or act on the app. Return only the zero-based candidate index as JSON. " +
      JSON.stringify({ context, candidates: candidates.map(({ role, action }) => ({ role, action })) }),
    )
    const { index } = JSON.parse(response) as { index?: unknown }
    return typeof index === "number" && Number.isInteger(index) &&
      index >= 0 && index < candidates.length ? index : undefined
  } catch {
    return undefined
  }
}

function invokeCodex(prompt: string) {
  return invokeCodexJson(prompt, schema)
}

export async function invokeCodexJson(prompt: string, outputSchema: object, timeout = 12_000) {
  const dir = await mkdtemp(join(tmpdir(), "simulation-codex-"))
  try {
    const schemaFile = join(dir, "selection.json")
    await writeFile(schemaFile, JSON.stringify(outputSchema))
    // Do not inherit application/database credentials or load repository MCP configuration.
    const names = ["PATH", "HOME", "USERPROFILE", "SystemRoot", "TMP", "TEMP", "TMPDIR", "CODEX_HOME",
      "OPENAI_API_KEY", "CODEX_API_KEY", "SSL_CERT_FILE", "NODE_EXTRA_CA_CERTS"]
    const env = Object.fromEntries(names.flatMap((key) =>
      process.env[key] === undefined ? [] : [[key, process.env[key]]]))
    const { stdout } = await run("codex", [
      "exec", "--cd", dir, "--skip-git-repo-check", "--sandbox", "read-only",
      "--ephemeral", "--ignore-user-config", "--output-schema", schemaFile, prompt,
    ], { cwd: dir, env, timeout, maxBuffer: 128_000 })
    return stdout.trim()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
