import { MedusaError } from "@medusajs/framework/utils"
import type { DemoRuntime } from "./runtime-config"

export function requestAsDemoActor(
  runtime: DemoRuntime,
  actor: { token: string },
) {
  return async ({
    method,
    path,
    body,
  }: {
    method: "GET" | "POST"
    path: string
    body?: Record<string, unknown>
  }): Promise<unknown> => {
    const url = new URL(path, runtime.origin)
    if (url.origin !== runtime.origin)
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Invalid demo endpoint.",
      )
    const response = await fetch(url, {
      method,
      headers: {
        authorization: `Bearer ${actor.token}`,
        "x-publishable-api-key": runtime.publishable_key,
        "content-type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok)
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `Demo actor request returned HTTP ${response.status}.`,
      )
    return response.json()
  }
}
