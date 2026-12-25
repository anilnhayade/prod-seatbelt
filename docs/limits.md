# Known limits and bypasses

prod-seatbelt inspects the command string an agent reports. It does not trace syscalls.

Known gaps in 0.1:

- Encoded payloads (`echo ... | base64 -d | sh`) are not fully decoded
- Unusual interpreters (`perl -e`, `php -r`, `python -c` with file deletes) are only partly classified
- A here-doc written to disk and executed later is a second command; the write may be gated, the later exec depends on the reported command
- `eval` is denied on live targets, but other dynamic loaders exist
- File edits are gated by path; a write to a copy path that is later synced to live is a separate operation
- Codex cannot `ask` from `PreToolUse`; risky live changes are denied until `prod-seatbelt approve`
- Cursor `preToolUse` does not enforce `ask`; Write/Delete on live paths are denied unless an approval ticket already exists
- Hooks fail open on some agent crash paths unless `failClosed` is set (Cursor shell hooks set this)

Treat every deny message as a guardrail, not as a guarantee. Limited credentials and off-site backups remain the real protection.
