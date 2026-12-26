import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parse as parseYaml } from "yaml";
import { parseDuration } from "./duration.js";
import {
  DEFAULT_APPROVAL_TTL_MS,
  DEFAULT_MAX_AGE_MS,
  type EnvironmentConfig,
  type EnvironmentRole,
  type LoadedConfig,
  type RiskLevel,
  type SeatbeltConfig,
  type VerifyCheck,
} from "./types.js";

const CONFIG_NAMES = ["seatbelt.yml", "seatbelt.yaml", ".seatbelt.yml", "prod-seatbelt.yml"];

function asStringArray(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map((item) => String(item)).filter(Boolean);
  }
  if (typeof value === "string") return [value];
  return [];
}

function asRole(value: unknown): EnvironmentRole {
  const role = String(value ?? "other").toLowerCase();
  if (role === "live" || role === "prod" || role === "production") return "live";
  if (role === "copy" || role === "staging" || role === "stage" || role === "test") return "copy";
  return "other";
}

function asRiskArray(value: unknown, fallback: RiskLevel[]): RiskLevel[] {
  const items = asStringArray(value).map((item) => item.toLowerCase());
  const allowed: RiskLevel[] = ["read", "write", "risky", "destructive"];
  const parsed = items.filter((item): item is RiskLevel => allowed.includes(item as RiskLevel));
  return parsed.length > 0 ? parsed : fallback;
}

function parseEnvironment(raw: unknown): EnvironmentConfig {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    role: asRole(obj.role ?? obj.kind ?? obj.type),
    hosts: asStringArray(obj.hosts ?? obj.host),
    paths: asStringArray(obj.paths ?? obj.path),
    services: asStringArray(obj.services ?? obj.service),
    databases: asStringArray(obj.databases ?? obj.database ?? obj.dbs),
  };
}

function parseChecks(raw: unknown): VerifyCheck[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, index) => {
    if (typeof item === "string") {
      return { name: `check-${index + 1}`, command: item, timeoutMs: 15_000 };
    }
    const obj = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    return {
      name: String(obj.name ?? `check-${index + 1}`),
      command: String(obj.command ?? obj.cmd ?? ""),
      expect: obj.expect === undefined ? undefined : String(obj.expect),
      timeoutMs: parseDuration(obj.timeout ?? "15s", 15_000),
    };
  }).filter((check) => check.command.length > 0);
}

export function defaultConfig(): SeatbeltConfig {
  return {
    version: 1,
    environments: {},
    neverTouch: [],
    backup: {
      maxAgeMs: DEFAULT_MAX_AGE_MS,
      directories: [".seatbelt/backups"],
      marker: ".seatbelt/backup.json",
    },
    approval: {
      ttlMs: DEFAULT_APPROVAL_TTL_MS,
      requiredFor: ["risky", "write"],
    },
    verify: {
      checks: [],
      runAfterChange: true,
    },
    rollback: {
      defaultNote: "Restore from the latest verified backup recorded by prod-seatbelt.",
      hints: {},
    },
    rules: { block: [], allow: [] },
    audit: { path: ".seatbelt/audit.jsonl", maskSecrets: true },
    failClosedOnLive: true,
    protectLocalProdPaths: true,
  };
}

export function parseConfigObject(raw: unknown): SeatbeltConfig {
  const base = defaultConfig();
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const environments: Record<string, EnvironmentConfig> = {};
  const envRaw = obj.environments;
  if (envRaw && typeof envRaw === "object" && !Array.isArray(envRaw)) {
    for (const [name, value] of Object.entries(envRaw as Record<string, unknown>)) {
      environments[name] = parseEnvironment(value);
    }
  }

  const backupRaw = obj.backup && typeof obj.backup === "object" ? (obj.backup as Record<string, unknown>) : {};
  const approvalRaw = obj.approval && typeof obj.approval === "object" ? (obj.approval as Record<string, unknown>) : {};
  const verifyRaw = obj.verify && typeof obj.verify === "object" ? (obj.verify as Record<string, unknown>) : {};
  const rollbackRaw = obj.rollback && typeof obj.rollback === "object" ? (obj.rollback as Record<string, unknown>) : {};
  const rulesRaw = obj.rules && typeof obj.rules === "object" ? (obj.rules as Record<string, unknown>) : {};
  const auditRaw = obj.audit && typeof obj.audit === "object" ? (obj.audit as Record<string, unknown>) : {};

  const hints: Record<string, string> = {};
  if (rollbackRaw.hints && typeof rollbackRaw.hints === "object") {
    for (const [key, value] of Object.entries(rollbackRaw.hints as Record<string, unknown>)) {
      hints[key] = String(value);
    }
  }

  return {
    version: Number(obj.version ?? 1),
    environments,
    neverTouch: asStringArray(obj.never_touch ?? obj.neverTouch),
    backup: {
      maxAgeMs: parseDuration(backupRaw.max_age ?? backupRaw.maxAge ?? "24h", DEFAULT_MAX_AGE_MS),
      directories: asStringArray(backupRaw.directories ?? backupRaw.paths).length
        ? asStringArray(backupRaw.directories ?? backupRaw.paths)
        : base.backup.directories,
      marker: String(backupRaw.marker ?? base.backup.marker),
      command: backupRaw.command ? String(backupRaw.command) : undefined,
    },
    approval: {
      ttlMs: parseDuration(approvalRaw.ttl ?? "15m", DEFAULT_APPROVAL_TTL_MS),
      requiredFor: asRiskArray(approvalRaw.required_for ?? approvalRaw.requiredFor, base.approval.requiredFor),
    },
    verify: {
      checks: parseChecks(verifyRaw.checks),
      runAfterChange: verifyRaw.run_after_change === undefined ? true : Boolean(verifyRaw.run_after_change),
    },
    rollback: {
      defaultNote: String(rollbackRaw.default_note ?? rollbackRaw.defaultNote ?? base.rollback.defaultNote),
      hints,
    },
    rules: {
      block: asStringArray(rulesRaw.block),
      allow: asStringArray(rulesRaw.allow),
    },
    audit: {
      path: String(auditRaw.path ?? base.audit.path),
      maskSecrets: auditRaw.mask_secrets === undefined ? true : Boolean(auditRaw.mask_secrets ?? auditRaw.maskSecrets),
    },
    failClosedOnLive: obj.fail_closed_on_live === undefined ? true : Boolean(obj.fail_closed_on_live),
    protectLocalProdPaths: obj.protect_local_prod_paths === undefined ? true : Boolean(obj.protect_local_prod_paths),
  };
}

export function findConfigPath(startDir: string): string | undefined {
  let current = resolve(startDir);
  for (;;) {
    for (const name of CONFIG_NAMES) {
      const candidate = join(current, name);
      if (existsSync(candidate)) return candidate;
    }
    const parent = dirname(current);
    if (parent === current) return undefined;
    current = parent;
  }
}

export function loadConfig(startDir: string): LoadedConfig | undefined {
  const configPath = findConfigPath(startDir);
  if (!configPath) return undefined;
  const text = readFileSync(configPath, "utf8");
  let raw: unknown;
  try {
    raw = configPath.endsWith(".json") ? JSON.parse(text) : parseYaml(text);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to parse ${configPath}: ${message}`);
  }
  const rootDir = dirname(configPath);
  return {
    config: parseConfigObject(raw),
    configPath,
    rootDir,
    stateDir: join(rootDir, ".seatbelt"),
  };
}

export function starterConfigYaml(): string {
  return `# prod-seatbelt production map
# Commit this file. It tells agents what is live, what is a copy, and what is never touched.
# Docs: https://github.com/anilnhayade/prod-seatbelt

version: 1

environments:
  live:
    role: live
    hosts:
      - prod.example.com
    paths:
      - /var/www/app
      - /etc/nginx
    services:
      - nginx
      - php-fpm
      - postgresql
    databases:
      - app_production
  copy:
    role: copy
    hosts:
      - staging.example.com
    paths:
      - /var/www/staging
    databases:
      - app_staging

never_touch:
  - /var/backups
  - /etc/letsencrypt
  - /root/.ssh

backup:
  max_age: 24h
  directories:
    - .seatbelt/backups
    - /var/backups/app
  marker: .seatbelt/backup.json
  # command: pg_dump -Fc app_production > .seatbelt/backups/app.dump

approval:
  ttl: 15m
  required_for:
    - write
    - risky

verify:
  run_after_change: true
  checks:
    - name: nginx-config
      command: nginx -t
    - name: http
      command: curl -fsS -o /dev/null -w "%{http_code}" http://127.0.0.1/
      expect: "200"
    - name: postgres
      command: pg_isready

rollback:
  default_note: Restore from the latest verified backup recorded in .seatbelt/backup.json
  hints:
    nginx: Restore the previous site config, then nginx -t && systemctl reload nginx
    postgresql: Restore the dump recorded in .seatbelt/backup.json with pg_restore
    app: Restore /var/www/app from the latest backup, then reload php-fpm

rules:
  block: []
  allow: []

audit:
  path: .seatbelt/audit.jsonl
  mask_secrets: true

fail_closed_on_live: true
`;
}
