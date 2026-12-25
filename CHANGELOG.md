# Changelog

## 0.1.0 — 2026-12-25

Initial private build. Not published to npm.

- Shared core: production map, command parser, backup gate, approval tickets, post-change verification, rollback notes, secret-masked audit log
- Adapters for Claude Code, OpenAI Codex CLI, and Cursor
- `prod-seatbelt init` detects installed agents and writes adapters plus a starter `seatbelt.yml`
- Claude Code plugin manifest, marketplace file, hooks, and safe-change skill
- Example production map for a VPS + nginx + Postgres setup
- Tests for the core, bypass attempts, and each adapter’s hook payloads
