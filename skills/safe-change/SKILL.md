---
name: safe-change
description: Run the prod-seatbelt workflow before changing a live server.
---

# Safe change workflow

Use this skill whenever a command might touch production.

1. **Map.** Read `seatbelt.yml`. Identify live hosts, paths, services, and databases.
2. **Copy first.** If a `role: copy` environment exists, reproduce the change there.
3. **Backup.** Run `prod-seatbelt backup --check`. If it fails, take a backup and record it. Do not continue without a verified backup.
4. **Diff.** Show the exact command or patch, the target, and the expected effect.
5. **Approve.** Wait for a human. Do not self-approve.
6. **Change.** Run only the approved command.
7. **Verify.** Run `prod-seatbelt verify` using the checks in `seatbelt.yml`.
8. **Rollback note.** Record how to undo the change with `prod-seatbelt rollback --note "..."`.

If a hook blocks a command, do not rewrite it to evade the check. Ask the human.

prod-seatbelt is a workflow guard, not a sandbox. Limited credentials and off-site backups remain the real protection.
