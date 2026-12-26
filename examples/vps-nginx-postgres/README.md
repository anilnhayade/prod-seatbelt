# Example: VPS + nginx + Postgres

This folder is a sample production map for a freelancer or small agency running one client site on a VPS.

1. Copy `seatbelt.yml` to the project root.
2. Replace `vps-live.example`, paths, and database names with your real map.
3. Point `backup.command` at the script that already dumps the database and files.
4. Run `npx prod-seatbelt init` and commit `seatbelt.yml` plus the adapter files.

The copy environment is where the agent should try a change first. Live writes need a backup newer than `backup.max_age`, a human approval, a post-change check, and a rollback note.

Do not put real passwords in this file. Connection strings belong in the server environment, not in chat or git.
