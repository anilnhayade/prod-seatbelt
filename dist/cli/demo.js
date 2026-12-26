import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { approveChange } from "../approval.js";
import { recordBackup } from "../backup.js";
import { loadConfig } from "../config.js";
import { evaluate } from "../decide.js";
import { afterChange } from "../post.js";
const DEMO_CONFIG = `version: 1
environments:
  live:
    role: live
    hosts: [demo-prod]
    paths: [APP_PATH]
    services: [nginx]
    databases: [app_production]
  copy:
    role: copy
    hosts: [demo-copy]
    paths: [COPY_PATH]
    databases: [app_staging]
never_touch:
  - BACKUP_PATH
backup:
  max_age: 24h
  directories: [.seatbelt/backups]
  marker: .seatbelt/backup.json
approval:
  ttl: 15m
verify:
  checks:
    - name: app-health
      command: node -e "process.stdout.write('ok')"
      expect: ok
rollback:
  default_note: Restore app.sqlite from the recorded backup
audit:
  path: .seatbelt/audit.jsonl
  mask_secrets: true
`;
export function runDemo() {
    const dir = mkdtempSync(join(tmpdir(), "prod-seatbelt-demo-"));
    const app = join(dir, "app");
    const copy = join(dir, "copy");
    const backups = join(dir, "backups");
    mkdirSync(app, { recursive: true });
    mkdirSync(copy, { recursive: true });
    mkdirSync(backups, { recursive: true });
    mkdirSync(join(dir, ".seatbelt", "backups"), { recursive: true });
    const db = join(app, "app.sqlite");
    writeFileSync(db, "invented-demo-db\n", "utf8");
    const config = DEMO_CONFIG
        .replaceAll("APP_PATH", app)
        .replaceAll("COPY_PATH", copy)
        .replaceAll("BACKUP_PATH", backups);
    writeFileSync(join(dir, "seatbelt.yml"), config, "utf8");
    const hostname = "laptop";
    const lines = [];
    const show = (title, command) => {
        const decision = evaluate({ command, cwd: dir, hostname, agent: "cli", consumeApproval: false });
        lines.push(`\n== ${title} ==`);
        lines.push(`$ ${command}`);
        lines.push(`${decision.action.toUpperCase()}: ${decision.reason}`);
    };
    lines.push("prod-seatbelt demo (invented data, throwaway directory)");
    lines.push(`workspace: ${dir}`);
    show("Read-only is allowed", `ls ${app}`);
    show("Destructive SQL on live is blocked", `psql -d app_production -c "DROP TABLE users"`);
    show("Live write without a backup is blocked", `cp ${copy}/index.html ${app}/index.html`);
    const backupFile = join(dir, ".seatbelt", "backups", "app.sqlite.bak");
    writeFileSync(backupFile, "invented-demo-db\n", "utf8");
    const loaded = loadConfig(dir);
    if (!loaded)
        throw new Error("demo config missing");
    recordBackup(loaded, backupFile, "record");
    show("Live write with a backup asks for approval", `cp ${copy}/index.html ${app}/index.html`);
    approveChange(loaded, {
        command: `cp ${copy}/index.html ${app}/index.html`,
        cwd: dir,
        rollbackNote: "Restore app.sqlite from .seatbelt/backups/app.sqlite.bak",
        approvedBy: "demo",
    });
    const allowed = evaluate({
        command: `cp ${copy}/index.html ${app}/index.html`,
        cwd: dir,
        hostname,
        agent: "cli",
    });
    lines.push("\n== After human approval ==");
    lines.push(`${allowed.action.toUpperCase()}: ${allowed.reason}`);
    const post = afterChange({ command: `cp ${copy}/index.html ${app}/index.html`, cwd: dir, hostname, agent: "cli" });
    lines.push("\n== Post-change verification ==");
    lines.push(post.message);
    process.stdout.write(`${lines.join("\n")}\n`);
    return 0;
}
//# sourceMappingURL=demo.js.map