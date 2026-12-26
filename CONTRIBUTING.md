# Contributing

Thanks for helping make live-server changes harder to get wrong.

## Development

```bash
git clone https://github.com/anilnhayade/prod-seatbelt.git
cd prod-seatbelt
npm install
npm test
npm run lint
```

Node.js 20 or newer is required.

Starter tasks are listed in [docs/good-first-issues.md](docs/good-first-issues.md).

## What to work on

- Parser coverage for another bypass (`ssh`, `bash -c`, quotes, chains, substitutions)
- A new agent adapter that reuses `evaluate()` from the core
- Clearer deny messages
- Docs and examples that use invented hosts and data only

Gemini CLI support is planned; keep new adapters thin.

## Pull requests

1. Add or update tests for the behaviour you change.
2. Keep runtime dependencies small.
3. Do not include real hostnames, credentials, client names, or production dumps.
4. Describe the user-facing change in the PR template.

## Adding an adapter

1. Parse the agent’s hook payload into `{ command, cwd, filePath }`.
2. Call `evaluate()` / `afterChange()`.
3. Render the agent’s native allow/deny/ask shape.
4. If the agent cannot `ask`, deny until `prod-seatbelt approve` records a ticket.
5. Add a test that feeds a realistic hook payload.

## Releasing

Maintainers release with staged publishing. Pushing a `v*` tag runs CI, which stages the package. A maintainer then approves it with 2FA on npmjs.com. Merging to `main` does not stage or publish. See [RELEASING.md](RELEASING.md).

## Code of conduct

This project follows [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
