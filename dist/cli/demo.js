import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { approveChange, recordRollbackNote } from "../approval.js";
import { readAudit } from "../audit.js";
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
function pause(ms) {
    if (ms <= 0)
        return;
    const sab = new SharedArrayBuffer(4);
    Atomics.wait(new Int32Array(sab), 0, 0, ms);
}
export function runDemo(options = {}) {
    const paceMs = options.paceMs ?? 0;
    const dir = mkdtempSync(join(tmpdir(), "prod-seatbelt-demo-"));
    const app = join(dir, "app");
    const copy = join(dir, "copy");
    const backups = join(dir, "backups");
    mkdirSync(app, { recursive: true });
    mkdirSync(copy, { recursive: true });
    mkdirSync(backups, { recursive: true });
    mkdirSync(join(dir, ".seatbelt", "backups"), { recursive: true });
    writeFileSync(join(app, "app.sqlite"), "invented-demo-db\n", "utf8");
    writeFileSync(join(copy, "index.html"), "<h1>copy</h1>\n", "utf8");
    const config = DEMO_CONFIG
        .replaceAll("APP_PATH", app)
        .replaceAll("COPY_PATH", copy)
        .replaceAll("BACKUP_PATH", backups);
    writeFileSync(join(dir, "seatbelt.yml"), config, "utf8");
    const hostname = "laptop";
    const display = (text) => text.replaceAll(dir, ".").replaceAll(`${dir}/`, "");
    const write = (text) => {
        process.stdout.write(`${display(text)}\n`);
        pause(paceMs);
    };
    const show = (title, command) => {
        const decision = evaluate({ command, cwd: dir, hostname, agent: "cli", consumeApproval: false });
        write(`\n== ${title} ==`);
        write(`$ ${command}`);
        write(`${decision.action.toUpperCase()}: ${decision.reason}`);
    };
    write("prod-seatbelt demo  ·  invented data, throwaway directory");
    write("story: block → backup gate → approve → change → verify → rollback + audit");
    show("1. Destructive SQL against the live database", `psql -d app_production -c "DROP TABLE users"`);
    show("2. Live write with no verified backup", `cp ${copy}/index.html ${app}/index.html`);
    const backupFile = join(dir, ".seatbelt", "backups", "app.sqlite.bak");
    writeFileSync(backupFile, "invented-demo-db\n", "utf8");
    const loaded = loadConfig(dir);
    if (!loaded)
        throw new Error("demo config missing");
    recordBackup(loaded, backupFile, "record");
    write("\n== 3. Record a verified backup ==");
    write(`$ prod-seatbelt backup --record ${backupFile}`);
    write("Recorded backup app.sqlite.bak");
    show("4. Same live write now asks for approval", `cp ${copy}/index.html ${app}/index.html`);
    approveChange(loaded, {
        command: `cp ${copy}/index.html ${app}/index.html`,
        cwd: dir,
        rollbackNote: "Restore app.sqlite from .seatbelt/backups/app.sqlite.bak",
        approvedBy: "demo",
    });
    write("\n== 5. Human approval with a rollback note ==");
    write('$ prod-seatbelt approve --command "cp …" --rollback "Restore app.sqlite from backup"');
    const allowed = evaluate({
        command: `cp ${copy}/index.html ${app}/index.html`,
        cwd: dir,
        hostname,
        agent: "cli",
    });
    write(`${allowed.action.toUpperCase()}: ${allowed.reason}`);
    write("\n== 6. Change, then verify ==");
    write(`$ cp ${copy}/index.html ${app}/index.html`);
    writeFileSync(join(app, "index.html"), "<h1>copy</h1>\n", "utf8");
    const post = afterChange({ command: `cp ${copy}/index.html ${app}/index.html`, cwd: dir, hostname, agent: "cli" });
    write(post.message);
    const noted = recordRollbackNote(loaded, "Restore app.sqlite from .seatbelt/backups/app.sqlite.bak", allowed.changeId);
    write("\n== 7. Rollback note + audit log ==");
    write(`$ prod-seatbelt rollback --note "Restore app.sqlite from backup"`);
    write(`Recorded rollback note for ${noted.id}`);
    write("$ prod-seatbelt log --limit 6");
    for (const event of readAudit(loaded, 6)) {
        write(`${event.action.padEnd(6)} ${event.ruleId.padEnd(20)} ${event.command}`);
    }
    write("\nCommand matching can be bypassed. Limited credentials and off-site backups remain the real protection.");
    return 0;
}
//# sourceMappingURL=demo.js.map