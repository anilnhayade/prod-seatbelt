# Releasing prod-seatbelt

This document is the release process. Do not publish, stage, or push a version tag until the owner approves.

Merging a pull request does **not** publish or stage the package. The `Release` workflow runs only when a `v*` tag is pushed, or when someone dispatches that workflow **from** a `v*` tag.

## Requirements

- npm CLI **11.15.0** or later
- Node **22.14.0** or later in the release job
- A granular npm token with **Read and write (stage only)** scope, stored as the `NPM_TOKEN` repository secret
- 2FA enabled on the npm account that will approve the staged version
- A **public** GitHub repository if you want provenance. npm does not generate provenance for private source repositories.

A stage-only token cannot run `npm publish`. That command fails with `E_STAGE_REQUIRED`. Use `npm stage publish`.

## Launch-day flow

1. Make the repository public, if provenance is required.
2. Confirm `NPM_TOKEN` is the stage-only granular token.
3. Confirm `package.json` has the version you intend to ship.
4. Push a version tag from the approved `main` commit:

```bash
git checkout main
git pull origin main
git tag v0.1.0
git push origin v0.1.0
```

5. GitHub Actions runs `.github/workflows/release.yml`. It lints, tests, and runs:

```bash
npm stage publish --provenance --access public
```

6. If `prod-seatbelt` does not exist on npm yet, staging creates a public placeholder version `0.0.0-stage`. The real `0.1.0` tarball stays private until approval.
7. The owner reviews the staged package on npmjs.com (**Staged Packages**) or with:

```bash
npm stage list prod-seatbelt
npm stage view <stage-id>
npm stage download <stage-id>
```

8. Approve with 2FA on npmjs.com, or:

```bash
npm stage approve <stage-id> --otp <code>
```

Reject a bad stage with `npm stage reject <stage-id>`.

9. After approval, `npx prod-seatbelt init` should install `0.1.0`.

`npm stage publish` does not need 2FA. Approval does.

## Manual fallback

Only after the owner approves, from a clean checkout of the tagged commit, with npm >= 11.15.0 and Node >= 22.14.0:

```bash
npm ci
npm test
npm stage publish --provenance --access public
```

Then approve the stage. Do not run `npm publish` with the stage-only token.

## Later: trusted publishing (OIDC), stage-only

After the first approved release, migrate off the long-lived token:

1. On npmjs.com, open the `prod-seatbelt` package → **Trusted publishing**.
2. Add a GitHub Actions publisher:
   - Organization or user: `anilnhayade`
   - Repository: `prod-seatbelt`
   - Workflow filename: `release.yml`
3. Allow **`npm stage publish` only**. Do not allow `npm publish`. Do not allow dist-tag changes unless you need them.
4. Complete the first successful stage within 2 days, or the trusted-publisher config expires.
5. Confirm a tag push still stages the package, and that a maintainer still approves with 2FA.
6. On the package **Publishing access** page, choose **Require two-factor authentication and disallow tokens**.
7. Revoke the `NPM_TOKEN` granular token on npmjs.com and delete the GitHub Actions secret.

Trusted publishing uses OIDC (`id-token: write`, already set on the release job). After the token is gone, remove `NODE_AUTH_TOKEN` from the workflow so the CLI authenticates with OIDC only.

Provenance is generated automatically for trusted publishing from a public repository on a GitHub-hosted runner. Keep `--provenance` until that migration is done.

## If a staged version must be replaced

Staged versions share the registry version index with published versions. You cannot stage `0.1.0` again while that stage still exists.

To replace a bad `0.1.0` stage:

```bash
npm stage reject cdf3fac6-2024-4ff4-a2a3-69d8f7d74f99 --otp <code>
```

Then either restage `0.1.0` from a fixed commit, or bump to `0.1.1`. Rejecting needs the owner's 2FA. Do not approve a stage that npm auto-corrected.

## What this workflow will not do

- It will not run on merge to `main`.
- It will not make a staged version installable.
- It will not approve a stage. Approval is a human 2FA step.
