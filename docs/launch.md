# Launch checklist

Do not publish, stage, or change repository visibility until the owner approves.

Merging to `main` does not stage or publish the package.

## Before making the repo public

- [ ] Owner reviews README, demo GIF, and comparison table
- [ ] Owner records or accepts `docs/demo.gif`
- [ ] Social preview uploaded: Settings → General → Social preview → `.github/social-preview.png`
- [ ] Topics applied from `docs/github-topics.md`
- [ ] Secret scan of git history

## npm staged publish (after approval)

The package is not published yet. The owner is creating a granular **Read and write (stage only)** token for the `NPM_TOKEN` secret.

Full steps: [RELEASING.md](../RELEASING.md).

1. Make the repository public if you want provenance.
2. Store the stage-only token as `NPM_TOKEN`.
3. Confirm `package.json` version.
4. Push a version tag. The Release workflow stages the package:

```bash
git checkout main
git pull origin main
git tag v0.1.0
git push origin v0.1.0
```

5. If this is the first stage, npm creates a public placeholder `0.0.0-stage`. The real version is not live yet.
6. Owner approves the staged package with 2FA on npmjs.com, or `npm stage approve <stage-id> --otp <code>`.

Do not run `npm publish` with a stage-only token. It fails with `E_STAGE_REQUIRED`.

## After approval

- [ ] `npx prod-seatbelt init` works on a clean machine
- [ ] npm page shows README, license, and version `0.1.0`
- [ ] Claude Code plugin install notes updated if the marketplace is public
- [ ] Later: trusted publishing limited to stage-only, then revoke `NPM_TOKEN`
