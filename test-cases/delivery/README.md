# Test case 01: delivery

The runnable app remains in `apps/storefront` and `apps/backend`. This case uses the existing authenticated checkout, staff desks, packing, dispatch, rider, and ETA flow. Do not run it with real customers, payments, or a production database.

## Run

1. Follow the existing [demo and trial setup](../../docs/deliveryapp-build.md) for disposable data, approved synthetic accounts, and `CLUB_DEMO_CONFIG`.
2. For the hosted-model path, set `CLUB_DEMO_POLICY=codex` on the test backend and make a signed-in Codex CLI available to the backend process. Use `CLUB_DEMO_POLICY=rules` for a model-free run. The existing Qwen option remains supported and is the default for backwards compatibility; without an Ollama origin it falls back to rules.
3. In Medusa Admin, start a prepaid run from **Demo Runs**. Choose **Member**, open the storefront as the assigned synthetic member, and place the order. Use the customer tracking view to check fulfillment and delivery updates.
4. Start a new run with a fresh actor group as **Kitchen**. Verify the agent places the order and advances the other eligible desks, but never confirms kitchen readiness for you. Mark it ready to let packing and delivery continue.

The model selects only when there are multiple eligible automated actions. The app handles ETA and transitions; the model neither invents travel times nor receives account tokens. The delivery implementation still scopes one order per run. Overlapping delivery orders are not added here.
