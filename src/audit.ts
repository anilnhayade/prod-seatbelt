import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { maskSecrets } from "./secrets.js";
import { ensureDir } from "./state.js";
import type { AuditEvent, LoadedConfig } from "./types.js";

export function auditFile(loaded: LoadedConfig): string {
  const configured = loaded.config.audit.path;
  return isAbsolute(configured) ? configured : resolve(loaded.rootDir, configured);
}

export function writeAudit(loaded: LoadedConfig, event: AuditEvent): void {
  const path = auditFile(loaded);
  ensureDir(dirname(path));
  const payload: AuditEvent = {
    ...event,
    command: loaded.config.audit.maskSecrets ? maskSecrets(event.command) : event.command,
    reason: loaded.config.audit.maskSecrets ? maskSecrets(event.reason) : event.reason,
  };
  appendFileSync(path, `${JSON.stringify(payload)}\n`, "utf8");
}

export function readAudit(loaded: LoadedConfig, limit = 50): AuditEvent[] {
  const path = auditFile(loaded);
  if (!existsSync(path)) return [];
  const lines = readFileSync(path, "utf8").split("\n").filter(Boolean);
  return lines.slice(-limit).map((line) => JSON.parse(line) as AuditEvent);
}
