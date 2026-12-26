# Launch checklist

Do not publish or change repository visibility until the owner approves.

## Before making the repo public

- [ ] Owner reviews README, demo GIF, and comparison table
- [ ] Owner records or accepts `docs/demo.gif`
- [ ] Social preview uploaded: Settings → General → Social preview → `.github/social-preview.png`
- [ ] Topics applied from `docs/github-topics.md`
- [ ] Secret scan of git history

## npm publish (after approval)

The package is not published yet. `NPM_TOKEN` is not set.

1. Make the repository public (provenance requires a public source repo).
2. Create an npm automation token and store it as the `NPM_TOKEN` Actions secret.
3. Confirm `package.json` version is the version you intend to ship.
4. Tag and push:

```bash
git checkout main
git pull origin main
git tag v0.1.0
git push origin v0.1.0
```

The `Release` workflow runs only on `v*` tags. It lints, tests, and runs:

```bash
npm publish --provenance --access public
```

Manual fallback, from a clean checkout of the approved commit:

```bash
npm ci
npm test
npm publish --access public
```

Do not run either path until the owner says to publish.

## After publish

- [ ] `npx prod-seatbelt init` works on a clean machine
- [ ] npm page shows README and license
- [ ] Claude Code plugin install notes updated if the marketplace is public
