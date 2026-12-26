# Good first issues

These are candidates for first contributions. They are listed here so the owner can open them after the repo is public. Do not treat this file as a live issue tracker.

## Parser

1. **Decode `base64 -d | sh` payloads** before classification. Today encoded one-liners can slip past the command parser.
2. **Classify `python -c` / `php -r` / `perl -e` deletes** that target mapped live paths.
3. **Follow simple here-docs** that write a script and then execute it in the same command string.

## Adapters

4. **Gemini CLI adapter** using the same `evaluate()` core. Keep it thin: parse the hook payload, render the native allow/deny shape.
5. **Codex `ask` support** once upstream `PreToolUse` enforces `permissionDecision: "ask"`. Until then, keep denying risky live changes.

## Workflow

6. **Backup command dry-run** in `prod-seatbelt backup --check` that verifies `backup.command` exists without running a destructive dump.
7. **Windows path matching** for live maps that use backslash paths.
8. **`prod-seatbelt doctor`** that checks hook files, config parse, backup age, and whether `prod-seatbelt` is on `PATH`.

## Docs and launch

9. **Record a Claude Code session** that hits the hook, not only the CLI demo.
10. **Add a copy-environment walkthrough** to `examples/` using invented hosts only.

Please use invented data. Do not paste real hostnames, credentials, or client dumps.
