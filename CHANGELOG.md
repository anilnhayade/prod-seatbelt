# Changelog

## Unreleased

- Fix npm publish/stage rewriting `bin` because the path used a leading `./`
- CLI `--version`
- CI pack check fails if the tarball lacks the bin or npm warns about auto-correcting `package.json`

Launch prep. Still not published to npm.

- Release workflow stages with `npm stage publish` instead of publishing live
- `RELEASING.md` describes tag → stage → owner 2FA approval, and the later OIDC migration

- Terminal demo GIF and VHS tape for the README
- npm metadata, pack smoke check, and a tag-only release workflow
- README hero, per-agent quickstart, comparison table, FAQ, and roadmap
- Social preview image and suggested GitHub topics
- Good-first-issue candidates

## 0.1.0 — 2026-12-25

Initial private build. Not published to npm.

- Shared core: production map, command parser, backup gate, approval tickets, post-change verification, rollback notes, secret-masked audit log
- Adapters for Claude Code, OpenAI Codex CLI, and Cursor
- `prod-seatbelt init` detects installed agents and writes adapters plus a starter `seatbelt.yml`
- Claude Code plugin manifest, marketplace file, hooks, and safe-change skill
- Example production map for a VPS + nginx + Postgres setup
- Tests for the core, bypass attempts, and each adapter’s hook payloads
