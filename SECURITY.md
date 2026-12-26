# Security

prod-seatbelt is a workflow guard for AI coding agents. It is not a sandbox, a privilege boundary, or a backup system.

## What it does not protect against

- Commands the agent runs outside hooked tools
- Obfuscation the parser does not follow (compiled binaries, unusual interpreters, encoded payloads)
- An agent or user with credentials that can delete backups or disable hooks
- A missing or stale off-site backup

Use a deploy account with limited rights. Keep backups off the machine the agent can reach.

## Reporting a vulnerability

Email the maintainer through the GitHub security advisory form for this repository, or open a private report if GitHub advisories are enabled.

Please include:

- The version or commit
- The agent and hook payload, if relevant
- A command or config that bypasses a documented gate
- Whether the issue is a parser bypass, a fail-open hook, or a secret leak in logs

Do not include real production credentials or client data.

## Secrets

Audit logs mask common password, token, and connection-string patterns. Masking is best-effort. Do not paste secrets into commands.

## Supported versions

| Version | Supported |
| --- | --- |
| 0.1.x | Yes |
