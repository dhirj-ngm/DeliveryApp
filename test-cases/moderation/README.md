# Test case 02: moderation

From the repository root, with Node 22.23.4+:

```bash
node --experimental-strip-types test-cases/moderation/server.ts
```

Open `http://127.0.0.1:4318`. The lab is single-user, loopback-only, uses fictional fixtures, and resets when the process exits.

- **Moderator:** advance the clock until both posts are reported. Keep the community notice and remove the post with a fictional email. The app checks both outcomes.
- **Author:** reset, publish both posts, and advance. Read the actual moderation outcomes without doing the reader's or moderator's job.
- **Reader:** reset, advance until posts appear, then report them. Other actors handle publishing and decisions.

Optional: prefix the launch command with `SIM_POLICY=codex` to select among eligible actions via the signed-in Codex CLI. The baseline policies decide what is allowed; the model only selects the next candidate. The event trail shows where each decision came from. This test case uses a deterministic fixture policy, not a legal compliance system.

Run unit tests:

```bash
node --experimental-strip-types --test test-cases/moderation/simulation.test.ts
```
