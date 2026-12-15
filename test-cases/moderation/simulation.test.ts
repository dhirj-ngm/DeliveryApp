import test from "node:test"
import assert from "node:assert/strict"
import { selectSimulationAction } from "../../apps/backend/src/lib/simulation/coordinator.ts"
import { chooseWithCodex } from "../../apps/backend/src/lib/simulation/codex.ts"
import { act, advance, start, view } from "./moderation.ts"

test("the policy never receives the human seat; invalid output falls back", async () => {
  const result = await selectSimulationAction([
    { role: "kitchen", action: "cook" },
    { role: "member", action: "order" },
    { role: "rider", action: "wait" },
  ], "kitchen", "delivery", async (options) => {
    assert.deepEqual(options.map(o => o.role), ["member", "rider"])
    return 99
  })
  assert.equal(result?.action.role, "member")
  assert.equal(result?.decisionSource, "rules")
})

test("Codex output is schema checked and fake responses cannot add actions", async () => {
  const options = [{ role: "author", action: "publish" }, { role: "reader", action: "report" }]
  assert.equal(await chooseWithCodex(options, "moderation", async () => '{"index":1}'), 1)
  assert.equal(await chooseWithCodex(options, "moderation", async () => '{"index":-1}'), undefined)
  assert.equal(await chooseWithCodex(options, "moderation", async () => '{"index":"1"}'), undefined)
  assert.equal(await chooseWithCodex(options, "moderation", async () => 'not json'), undefined)
})

test("as moderator, constrain visibility and leave decisions to the human", async () => {
  const w = start("moderator")
  assert.equal(view(w).posts.length, 0)
  for (let i = 0; i < 6; i++) await advance(w)
  assert.equal(w.history.length, 4)
  assert.equal(w.history.some(e => e.action.role === "moderator"), false)
  assert.throws(() => act(w, { action: "publish", post: 1 }), /not available/)
  act(w, { action: "keep", post: 1 })
  act(w, { action: "remove", post: 2 })
  assert.equal(view(w).result?.passed, true)
})

test("as author, no bot publishes; simulated moderator handles both outcomes", async () => {
  const w = start("author")
  await advance(w)
  assert.equal(w.history.length, 0)
  act(w, { action: "publish", post: 1 })
  act(w, { action: "publish", post: 2 })
  for (let i = 0; i < 6; i++) await advance(w, async () => 0)
  assert.equal(w.history.filter(e => e.action.role === "author").every(e => e.source === "human"), true)
  assert.equal(view(w).result?.passed, true)
  assert(w.history.some(e => e.source === "model"))
})
