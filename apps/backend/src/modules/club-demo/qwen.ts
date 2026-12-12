import type { DemoAction, DemoRun } from "./scenario"

export async function chooseWithQwen(
  actions: readonly DemoAction[],
  scenario: DemoRun["scenario"],
) {
  const origin = process.env.CLUB_DEMO_OLLAMA_ORIGIN
  if (!origin || actions.length < 2) return undefined

  try {
    const response = await fetch(new URL("/api/chat", origin), {
      method: "POST",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(4000),
      body: JSON.stringify({
        model: process.env.CLUB_DEMO_OLLAMA_MODEL || "qwen3:1.7b",
        stream: false,
        think: false,
        options: { temperature: 0, num_ctx: 1024, num_predict: 32 },
        format: {
          type: "object",
          properties: {
            index: { type: "integer", minimum: 0, maximum: actions.length - 1 },
          },
          required: ["index"],
          additionalProperties: false,
        },
        messages: [
          {
            role: "system",
            content:
              "Choose the next eligible action for this synthetic store. For a mixed order, start grocery picking before kitchen prep when it would keep a meal warm. Return only the candidate index.",
          },
          {
            role: "user",
            content: JSON.stringify({
              scenario,
              candidates: actions.map(({ role, action }) => ({ role, action })),
            }),
          },
        ],
      }),
    })
    if (!response.ok) return undefined

    const { message } = (await response.json()) as {
      message?: { content?: string }
    }
    const result = JSON.parse(message?.content ?? "") as { index?: number }
    const index = result?.index
    return Number.isInteger(index) && index! >= 0 && index! < actions.length
      ? index
      : undefined
  } catch {
    return undefined
  }
}
