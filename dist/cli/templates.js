export const HOOK_WRAPPER = `#!/bin/sh
# Resolve prod-seatbelt from PATH, local node_modules, or npx.
set -e
if command -v prod-seatbelt >/dev/null 2>&1; then
  exec prod-seatbelt "$@"
fi
if [ -x "./node_modules/.bin/prod-seatbelt" ]; then
  exec ./node_modules/.bin/prod-seatbelt "$@"
fi
ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
if [ -x "$ROOT/node_modules/.bin/prod-seatbelt" ]; then
  exec "$ROOT/node_modules/.bin/prod-seatbelt" "$@"
fi
exec npx --yes prod-seatbelt "$@"
`;
export function claudeSettings() {
    return {
        hooks: {
            PreToolUse: [
                {
                    matcher: "Bash|Edit|Write",
                    hooks: [
                        {
                            type: "command",
                            command: "sh \"$(git rev-parse --show-toplevel)/.seatbelt/hook.sh\" hook claude-code --phase pre",
                            timeout: 15,
                        },
                    ],
                },
            ],
            PostToolUse: [
                {
                    matcher: "Bash|Edit|Write",
                    hooks: [
                        {
                            type: "command",
                            command: "sh \"$(git rev-parse --show-toplevel)/.seatbelt/hook.sh\" hook claude-code --phase post",
                            timeout: 30,
                        },
                    ],
                },
            ],
        },
    };
}
export function codexHooks() {
    return {
        description: "prod-seatbelt safe-change workflow for live systems",
        hooks: {
            PreToolUse: [
                {
                    matcher: "Bash|apply_patch|Edit|Write",
                    hooks: [
                        {
                            type: "command",
                            command: "sh \"$(git rev-parse --show-toplevel)/.seatbelt/hook.sh\" hook codex --phase pre",
                            timeout: 15,
                            statusMessage: "prod-seatbelt checking live-change policy",
                        },
                    ],
                },
            ],
            PostToolUse: [
                {
                    matcher: "Bash|apply_patch|Edit|Write",
                    hooks: [
                        {
                            type: "command",
                            command: "sh \"$(git rev-parse --show-toplevel)/.seatbelt/hook.sh\" hook codex --phase post",
                            timeout: 30,
                            statusMessage: "prod-seatbelt verifying the change",
                        },
                    ],
                },
            ],
        },
    };
}
export function cursorHooks() {
    return {
        version: 1,
        hooks: {
            beforeShellExecution: [
                {
                    command: ".seatbelt/hook.sh hook cursor --phase pre",
                    timeout: 15,
                    failClosed: true,
                },
            ],
            afterShellExecution: [
                {
                    command: ".seatbelt/hook.sh hook cursor --phase post",
                    timeout: 30,
                },
            ],
            preToolUse: [
                {
                    matcher: "Write|Delete",
                    command: ".seatbelt/hook.sh hook cursor --phase pre",
                    timeout: 15,
                    failClosed: true,
                },
            ],
            afterFileEdit: [
                {
                    command: ".seatbelt/hook.sh hook cursor --phase post",
                    timeout: 30,
                },
            ],
        },
    };
}
export const CURSOR_RULE = `---
description: Safe-change workflow for live servers
alwaysApply: true
---

This project uses prod-seatbelt. Before changing a live host, path, service, or database:

1. Read seatbelt.yml and treat every \`role: live\` entry as production.
2. Work on the copy environment first when one is declared.
3. Confirm a recent backup exists (\`prod-seatbelt backup --check\`).
4. Show the exact command, the target, and the rollback step, then wait for approval.
5. After the change, run \`prod-seatbelt verify\` and record a rollback note.

Never print passwords, tokens, or \`.env\` contents. Never delete backups.
Command matching can be bypassed. Limited credentials and off-site backups remain the real protection.
`;
export const CLAUDE_SKILL = `---
name: safe-change
description: Run the prod-seatbelt workflow before changing a live server.
---

# Safe change workflow

Use this skill whenever a command might touch production.

1. **Map.** Read \`seatbelt.yml\`. Identify live hosts, paths, services, and databases.
2. **Copy first.** If a \`role: copy\` environment exists, reproduce the change there.
3. **Backup.** Run \`prod-seatbelt backup --check\`. If it fails, take a backup and record it. Do not continue without a verified backup.
4. **Diff.** Show the exact command or patch, the target, and the expected effect.
5. **Approve.** Wait for a human. Do not self-approve. On Codex, the human runs \`prod-seatbelt approve\`.
6. **Change.** Run only the approved command.
7. **Verify.** Run \`prod-seatbelt verify\` using the checks in \`seatbelt.yml\`.
8. **Rollback note.** Record how to undo the change with \`prod-seatbelt rollback --note "..."\`.

If a hook blocks a command, do not rewrite it to evade the check. Ask the human.
`;
export const AGENTS_SNIPPET = `# Production safety

This repository uses [prod-seatbelt](https://github.com/anilnhayade/prod-seatbelt).
Follow the workflow in \`seatbelt.yml\`: map → backup → approve → change → verify → rollback note.
Do not run destructive commands against live targets. Do not paste secrets into chat or logs.
`;
//# sourceMappingURL=templates.js.map