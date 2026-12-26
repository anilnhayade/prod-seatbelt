# prod-seatbelt

**A safe-change workflow for AI coding agents on live servers: map → backup → approve → verify → rollback.**

[![CI](https://github.com/anilnhayade/prod-seatbelt/actions/workflows/ci.yml/badge.svg)](https://github.com/anilnhayade/prod-seatbelt/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/prod-seatbelt.svg)](https://www.npmjs.com/package/prod-seatbelt)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](package.json)

Command guards catch `rm -rf`. They do not ask whether a backup exists, whether a human approved the change, or how to undo it. prod-seatbelt does.

<p align="center">
  <img src="docs/demo.gif" alt="Terminal demo: DROP TABLE blocked, backup gate, approval, verify, rollback note, and audit log" width="900">
</p>

<p align="center"><sub>Invented data. Reproduce with <code>npx prod-seatbelt demo</code> or <code>vhs docs/demo.tape</code>.</sub></p>

## Why this exists

In 2026 an agent deleted a production database and its backup volume in one call. Written rules forbade it. Nothing enforced them.

prod-seatbelt sits in the agent’s hook path and enforces a workflow:

1. **Production map** — `seatbelt.yml` declares live hosts, paths, services, and databases.
2. **Backup gate** — a risky live change is refused unless a verified backup is newer than `backup.max_age`.
3. **Human approval** — the exact command, target, and rollback step are shown first.
4. **Post-change verification** — health checks you define run after the change.
5. **Rollback note** — every gated change records how to undo it.
6. **Audit log** — decisions are written locally with secrets masked.

It also blocks obviously destructive commands against prod targets (`DROP`, `TRUNCATE`, `DELETE`/`UPDATE` without `WHERE`, recursive deletes, force push, hard reset, disk format, backup deletion), including the same commands sent through `ssh`.

## 30-second quickstart

```bash
# from the project that deploys to a live server
npx prod-seatbelt init
```

Edit `seatbelt.yml` so the hosts, paths, and database names match your map. Then:

```bash
npx prod-seatbelt backup --check
npx prod-seatbelt check --command 'ssh prod.example.com systemctl reload nginx'
npx prod-seatbelt demo
```

Until the package is published, install from this repository:

```bash
git clone https://github.com/anilnhayade/prod-seatbelt.git
cd prod-seatbelt
npm install
npm run build
npm link
```

### Claude Code

```bash
npx prod-seatbelt init --claude
```

Or, after the repo is public:

```text
/plugin marketplace add anilnhayade/prod-seatbelt
/plugin install prod-seatbelt@prod-seatbelt
```

`init` writes `.claude/settings.json` hooks (`PreToolUse` / `PostToolUse` on `Bash|Edit|Write`) and `.claude/skills/safe-change/SKILL.md`. The hook returns `allow`, `deny`, or `ask`.

### OpenAI Codex CLI

```bash
npx prod-seatbelt init --codex
```

Then open `/hooks` and trust the new definitions. Codex currently treats hook `ask` as a failure and continues the tool call, so risky live changes are **denied** until you run:

```bash
prod-seatbelt approve --id <change-id> --rollback "how to undo this"
```

Keep `approval_policy = "on-request"` for interactive work.

### Cursor

```bash
npx prod-seatbelt init --cursor
```

`init` writes `.cursor/hooks.json` (`beforeShellExecution` with `failClosed: true`) and `.cursor/rules/prod-seatbelt.mdc`. Shell hooks can `allow`, `deny`, or `ask`. Write/Delete on live paths are denied until an approval ticket exists, because Cursor `preToolUse` does not enforce `ask`.

## How it compares

Checked against the public READMEs of [destructive_command_guard](https://github.com/dicklesworthstone/destructive_command_guard), [cc-safety-net](https://github.com/kenryu42/cc-safety-net), and [shellfirm](https://github.com/kaplanelad/shellfirm) in December 2026.

| | prod-seatbelt | destructive_command_guard | cc-safety-net | shellfirm |
| --- | --- | --- | --- | --- |
| Blocks destructive commands | Yes, on mapped prod targets | Yes, 50+ packs, many agents | Yes, plus secret-file reads | Yes, 500+ checks, humans and agents |
| Production map (hosts, paths, DBs) | Yes, committed `seatbelt.yml` | No dedicated prod map | No dedicated prod map | Context: SSH, root, prod Kubernetes |
| Backup required before a live change | Yes | No | No | No |
| Human approval of the exact change | Yes | Allow-once / explain, not a backup workflow | Policy presets | Challenge prompt (`yes`, math, Enter) |
| Post-change health checks | Yes | No | No | No |
| Rollback note | Yes | Suggests safer alternatives | No | Suggests safer alternatives |
| Audit log | Yes, secrets masked | History / explain | Local block log | Yes, with replay |
| Claude Code, Codex CLI, Cursor | Yes | Yes, plus many others | Yes, plus many others | Yes, plus shell hooks |

Use a blocklist tool **and** this workflow if you want both. They solve different problems. dcg and cc-safety-net cover more agents and more command shapes today. prod-seatbelt’s difference is the live-change workflow.

## Config reference

Commit `seatbelt.yml` at the project root.

```yaml
version: 1

environments:
  live:
    role: live                 # live | copy
    hosts: [prod.example.com]
    paths: [/var/www/app]
    services: [nginx, postgresql]
    databases: [app_production]
  copy:
    role: copy
    hosts: [staging.example.com]
    paths: [/var/www/staging]
    databases: [app_staging]

never_touch:
  - /var/backups
  - /etc/letsencrypt

backup:
  max_age: 24h
  directories: [.seatbelt/backups, /var/backups/app]
  marker: .seatbelt/backup.json
  # command: pg_dump -Fc app_production > .seatbelt/backups/app.dump

approval:
  ttl: 15m
  required_for: [write, risky]

verify:
  run_after_change: true
  checks:
    - name: nginx-config
      command: nginx -t
    - name: http
      command: curl -fsS -o /dev/null -w "%{http_code}" http://127.0.0.1/
      expect: "200"

rollback:
  default_note: Restore from the latest verified backup
  hints:
    nginx: Restore the previous site config, nginx -t, reload nginx

rules:
  block: []
  allow: []

audit:
  path: .seatbelt/audit.jsonl
  mask_secrets: true

fail_closed_on_live: true
```

A full VPS example lives in [`examples/vps-nginx-postgres/`](examples/vps-nginx-postgres/).

## CLI

| Command | Purpose |
| --- | --- |
| `init` | Detect agents, write adapters and a starter map |
| `check --command "..."` | Evaluate a command without running it |
| `backup` / `backup --check` / `backup --record <path>` | Create or verify a backup marker |
| `approve --id <id> --rollback "..."` | Record human approval and a rollback note |
| `pending` | List changes waiting for approval |
| `verify` | Run the health checks in `seatbelt.yml` |
| `rollback --note "..."` | Attach a rollback note to the last change |
| `status` / `log` | Show backup state and the audit log |
| `demo` | Walk through the workflow on invented data |
| `hook <agent> --phase pre\|post` | Adapter entry point used by agent hooks |

## FAQ

**Does this replace a command blocklist?**  
No. prod-seatbelt blocks obvious destructive commands on mapped prod targets, then adds backup, approval, verify, and rollback. dcg, cc-safety-net, and shellfirm go deeper on command shapes and agent coverage.

**Can an agent bypass it?**  
Yes. Command matching can be bypassed. An agent can hide a command in a binary, a language runtime, or a here-doc the parser does not follow. Hooks only see tool calls the agent reports. **Limited credentials and off-site backups remain the real protection.**

**What if there is no `seatbelt.yml`?**  
prod-seatbelt stays inactive. It does not police unrelated repositories.

**Why does Codex deny instead of asking?**  
Codex `PreToolUse` does not support `permissionDecision: "ask"` yet. Returning `ask` would fail open. prod-seatbelt denies until `prod-seatbelt approve` records a ticket.

**Where do logs live?**  
`.seatbelt/audit.jsonl` in the project. Secrets are masked. The directory is gitignored by `init`.

**Is this a sandbox?**  
No. It does not contain processes, rotate secrets, or replace SSH access control.

## Roadmap

- Gemini CLI adapter (February)
- More agents on the same core (thin adapters only)
- Stronger parser coverage for encoded payloads and unusual interpreters
- Optional snapshot helpers for common VPS backup scripts

## Limits

See [docs/limits.md](docs/limits.md). Give the agent a deploy user that cannot drop databases or delete backup volumes. Keep backups off the machine the agent can reach.

## Launch status

This repository is **v0.1.0** and is not published to npm yet. The npm badge will stay empty until the first staged version is approved. Release steps are in [RELEASING.md](RELEASING.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), and [docs/good-first-issues.md](docs/good-first-issues.md).

## License

MIT © 2026 Anil Nhayade
