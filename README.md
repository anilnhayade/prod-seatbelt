# prod-seatbelt

**A safe-change workflow for AI coding agents on live servers: map → backup → approve → verify → rollback.**

Command blocklists catch `rm -rf`. They do not ask whether a backup exists, whether a human approved the change, or how to undo it. prod-seatbelt does.

<p align="center">
  <img src="docs/demo-placeholder.svg" alt="Demo GIF placeholder: agent blocked from DROP TABLE until backup and approval" width="720">
</p>

<p align="center"><em>GIF / asciinema placeholder. Record the 60-second demo from <code>npx prod-seatbelt demo</code> before launch.</em></p>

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
npx prod-seatbelt backup --check          # must pass before a live write
npx prod-seatbelt check --command 'ssh prod.example.com systemctl reload nginx'
npx prod-seatbelt demo                    # throwaway walkthrough, invented data
```

Until the package is published, install from this repository:

```bash
git clone https://github.com/anilnhayade/prod-seatbelt.git
cd prod-seatbelt
npm install
npm run build
npm link
```

## How it compares

| | prod-seatbelt | destructive_command_guard | cc-safety-net | shellfirm |
| --- | --- | --- | --- | --- |
| Destructive command guard | Yes | Yes | Yes | Yes |
| Production map (hosts, paths, DBs) | Yes | No | No | Partial context |
| Backup required before a live change | Yes | No | No | No |
| Human approval of the exact change | Yes | No | No | Challenge prompt |
| Post-change health checks | Yes | No | No | No |
| Rollback note + audit log | Yes | No | Local block log | Audit trail |
| Claude Code, Codex CLI, Cursor | Yes | Yes | Yes | Agent hooks |

Use a blocklist tool **and** this workflow if you want both. They solve different problems.

## Per-agent setup

`npx prod-seatbelt init` detects installed agents and writes adapters. Force a target with `--claude`, `--codex`, `--cursor`, or `--all`.

### Claude Code

**Plugin** (after the repo is public):

```text
/plugin marketplace add anilnhayade/prod-seatbelt
/plugin install prod-seatbelt@prod-seatbelt
```

**Project hooks** (`init` writes these):

- `.claude/settings.json` — `PreToolUse` / `PostToolUse` on `Bash|Edit|Write`
- `.claude/skills/safe-change/SKILL.md`

The hook returns `permissionDecision`: `allow`, `deny`, or `ask`.

### OpenAI Codex CLI

`init` writes `.codex/hooks.json` with `PreToolUse` and `PostToolUse`. Codex currently treats `permissionDecision: "ask"` as a hook failure and **continues the tool call**, so prod-seatbelt **denies** risky live changes until a human runs:

```bash
prod-seatbelt approve --id <change-id> --rollback "how to undo this"
```

Then retry the command. After `init`, open `/hooks` in Codex and trust the new hook definitions.

Keep `approval_policy = "on-request"` for interactive work. Hooks are a workflow guard, not a replacement for the sandbox.

### Cursor

`init` writes:

- `.cursor/hooks.json` — `beforeShellExecution` (`failClosed: true`), `afterShellExecution`, `preToolUse` for Write/Delete, `afterFileEdit`
- `.cursor/rules/prod-seatbelt.mdc` — always-on workflow rule

`beforeShellExecution` can return `allow`, `deny`, or `ask`.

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
  block: []                    # extra regexes, applied on live targets
  allow: []                    # extra regexes that skip the workflow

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

## Limits

Command matching can be bypassed. An agent can hide a command in a binary, a language runtime, or a here-doc the parser does not follow. Hooks only see tool calls the agent reports.

**Limited credentials and off-site backups remain the real protection.** Give the agent a deploy user that cannot drop databases or delete backup volumes. Keep backups off the machine the agent can reach.

prod-seatbelt does not sandbox processes, rotate secrets, or replace SSH access control.

## Launch status

This repository is **v0.1.0** and is not published to npm yet. The name `prod-seatbelt` is reserved for that package.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## License

MIT © 2026 Anil Nhayade
