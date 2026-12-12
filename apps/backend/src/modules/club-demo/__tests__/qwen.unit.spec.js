import { chooseWithQwen } from "../qwen"

const actions = [
  {
    role: "groceries",
    action: "mark_ready",
    orderId: "private-order",
    fingerprint: "private-lines",
  },
  {
    role: "kitchen",
    action: "mark_ready",
    orderId: "private-order",
    fingerprint: "private-lines",
  },
]

test("sends only action descriptors to Qwen and ignores an unavailable model", async () => {
  const prior = process.env.CLUB_DEMO_OLLAMA_ORIGIN
  process.env.CLUB_DEMO_OLLAMA_ORIGIN = "http://127.0.0.1:11434"
  const fetch = jest
    .spyOn(global, "fetch")
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ message: { content: '{"index":1}' } }),
    })
    .mockRejectedValueOnce(new Error("timeout"))
  try {
    await expect(chooseWithQwen(actions, "prepaid")).resolves.toBe(1)
    const request = JSON.parse(fetch.mock.calls[0][1].body)
    expect(request.model).toBe("qwen3:1.7b")
    expect(request.messages[1].content).not.toContain("private-")
    await expect(chooseWithQwen(actions, "prepaid")).resolves.toBeUndefined()
    await expect(
      chooseWithQwen(actions.slice(0, 1), "prepaid"),
    ).resolves.toBeUndefined()
    expect(fetch).toHaveBeenCalledTimes(2)
  } finally {
    fetch.mockRestore()
    if (prior === undefined) delete process.env.CLUB_DEMO_OLLAMA_ORIGIN
    else process.env.CLUB_DEMO_OLLAMA_ORIGIN = prior
  }
})
