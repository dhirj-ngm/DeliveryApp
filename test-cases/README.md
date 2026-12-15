# Phase 1: role-switching simulator

Delivery and moderation are **test cases for one simulator**, not separate repositories or models.

- [Delivery](delivery/README.md): existing Medusa storefront and staff workflows.
- [Moderation](moderation/README.md): a standalone loopback-only app with author, reader, and moderator seats.
- Shared decision layer: `apps/backend/src/lib/simulation`. It keeps the selected human role out of the automated action list, accepts only a candidate index, and falls back to rules if the model cannot decide. Domain adapters enumerate actions and check outcomes.
- Project reading: `tools/simulator/map-project.ts` asks Codex for a draft map, separating code evidence from proposed world defaults. Review the draft before wiring actions. It does not automatically generate executable adapters.

## Draft a project map

Use a machine with Node 22.23.4+ and a signed-in Codex CLI. Review each file before passing it: the selected source is sent to the configured Codex model. Use only synthetic/test data and never pass secrets.

From the repository root:

```bash
node --experimental-strip-types tools/simulator/map-project.ts \
  apps/backend/src/modules/club-demo/scenario.ts \
  apps/backend/src/modules/club-demo/execute-tick.ts \
  apps/backend/src/lib/club-locality.ts
```

For moderation, point the same command at `test-cases/moderation/moderation.ts`.
No model download is required for the Codex path. Model comparison and fine-tuning are Phase 2; separate Codex subagent sessions are not part of this patch.
