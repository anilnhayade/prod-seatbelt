import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { recordBackup } from "../src/backup.js";
import { loadConfig } from "../src/config.js";

export const LIVE_HOST = "prod.example.test";
export const LIVE_PATH = "/var/www/app";

export function makeProject(overrides = ""): { dir: string; livePath: string } {
  const dir = mkdtempSync(join(tmpdir(), "prod-seatbelt-"));
  const livePath = join(dir, "live-app");
  mkdirSync(livePath, { recursive: true });
  mkdirSync(join(dir, ".seatbelt", "backups"), { recursive: true });
  const yaml = `version: 1
environments:
  live:
    role: live
    hosts:
      - ${LIVE_HOST}
    paths:
      - ${livePath}
      - ${LIVE_PATH}
    services:
      - nginx
      - postgresql
    databases:
      - app_production
  copy:
    role: copy
    hosts:
      - staging.example.test
    paths:
      - ${join(dir, "copy-app")}
    databases:
      - app_staging
never_touch:
  - ${join(dir, "backups")}
  - /var/backups
backup:
  max_age: 24h
  directories:
    - .seatbelt/backups
  marker: .seatbelt/backup.json
approval:
  ttl: 15m
verify:
  checks:
    - name: health
      command: node -e "process.stdout.write('ok')"
      expect: ok
rollback:
  default_note: Restore from the recorded backup
audit:
  path: .seatbelt/audit.jsonl
  mask_secrets: true
fail_closed_on_live: true
${overrides}
`;
  writeFileSync(join(dir, "seatbelt.yml"), yaml, "utf8");
  return { dir, livePath };
}

export function withBackup(dir: string): void {
  const backupPath = join(dir, ".seatbelt", "backups", "app.bak");
  writeFileSync(backupPath, "backup\n", "utf8");
  const loaded = loadConfig(dir);
  if (!loaded) throw new Error("config missing");
  recordBackup(loaded, backupPath);
}

export const laptop = { hostname: "dev-laptop" };
