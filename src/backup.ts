import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { ensureDir, readJson, writeJson } from "./state.js";
import type { BackupStatus, LoadedConfig } from "./types.js";

export interface BackupMarker {
  recordedAt: string;
  path: string;
  sha256?: string;
  source: "command" | "record" | "scan";
}

function resolveFromRoot(rootDir: string, maybeRelative: string): string {
  return isAbsolute(maybeRelative) ? maybeRelative : resolve(rootDir, maybeRelative);
}

function hashFile(path: string): string | undefined {
  try {
    const stat = statSync(path);
    if (!stat.isFile()) return undefined;
    return createHash("sha256").update(readFileSync(path)).digest("hex");
  } catch {
    return undefined;
  }
}

function newestFile(dir: string): { path: string; mtimeMs: number } | undefined {
  if (!existsSync(dir)) return undefined;
  let best: { path: string; mtimeMs: number } | undefined;
  const walk = (current: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      const mtimeMs = statSync(full).mtimeMs;
      if (!best || mtimeMs > best.mtimeMs) best = { path: full, mtimeMs };
    }
  };
  try {
    walk(dir);
  } catch {
    return undefined;
  }
  return best;
}

export function checkBackup(loaded: LoadedConfig, now = new Date()): BackupStatus {
  const markerPath = resolveFromRoot(loaded.rootDir, loaded.config.backup.marker);
  const marker = readJson<BackupMarker | undefined>(markerPath, undefined);
  if (marker?.path) {
    const backupPath = resolveFromRoot(loaded.rootDir, marker.path);
    if (!existsSync(backupPath)) {
      return { ok: false, reason: `Backup marker points to missing path ${backupPath}` };
    }
    if (marker.sha256) {
      const actual = hashFile(backupPath);
      if (actual && actual !== marker.sha256) {
        return { ok: false, reason: `Backup checksum mismatch for ${backupPath}` };
      }
    }
    const recordedAt = Date.parse(marker.recordedAt);
    const ageMs = Number.isFinite(recordedAt) ? now.getTime() - recordedAt : now.getTime() - statSync(backupPath).mtimeMs;
    if (ageMs > loaded.config.backup.maxAgeMs) {
      return {
        ok: false,
        reason: `Latest backup is older than the configured max age`,
        path: backupPath,
        ageMs,
        recordedAt: marker.recordedAt,
      };
    }
    return {
      ok: true,
      reason: `Verified backup at ${backupPath}`,
      path: backupPath,
      ageMs,
      recordedAt: marker.recordedAt,
    };
  }

  for (const directory of loaded.config.backup.directories) {
    const dir = resolveFromRoot(loaded.rootDir, directory);
    const newest = newestFile(dir);
    if (!newest) continue;
    const ageMs = now.getTime() - newest.mtimeMs;
    if (ageMs <= loaded.config.backup.maxAgeMs) {
      return {
        ok: true,
        reason: `Found recent backup file ${newest.path}`,
        path: newest.path,
        ageMs,
        recordedAt: new Date(newest.mtimeMs).toISOString(),
      };
    }
  }

  return {
    ok: false,
    reason: "No verified backup newer than the configured max age. Run `prod-seatbelt backup` first.",
  };
}

export function recordBackup(loaded: LoadedConfig, backupPath: string, source: BackupMarker["source"] = "record"): BackupMarker {
  const resolved = resolveFromRoot(loaded.rootDir, backupPath);
  if (!existsSync(resolved)) {
    throw new Error(`Backup path does not exist: ${resolved}`);
  }
  const marker: BackupMarker = {
    recordedAt: new Date().toISOString(),
    path: resolved,
    sha256: hashFile(resolved),
    source,
  };
  const markerPath = resolveFromRoot(loaded.rootDir, loaded.config.backup.marker);
  writeJson(markerPath, marker);
  return marker;
}

export function runBackup(loaded: LoadedConfig): BackupMarker {
  const backupDir = resolveFromRoot(loaded.rootDir, loaded.config.backup.directories[0] ?? ".seatbelt/backups");
  ensureDir(backupDir);
  if (loaded.config.backup.command) {
    const result = spawnSync(loaded.config.backup.command, {
      shell: true,
      cwd: loaded.rootDir,
      encoding: "utf8",
    });
    if (result.status !== 0) {
      throw new Error(`Backup command failed: ${result.stderr || result.stdout || `exit ${result.status}`}`);
    }
    const newest = newestFile(backupDir);
    if (!newest) {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const logPath = join(backupDir, `backup-${stamp}.log`);
      writeFileSync(logPath, `${result.stdout}\n${result.stderr}\n`, "utf8");
      return recordBackup(loaded, logPath, "command");
    }
    return recordBackup(loaded, newest.path, "command");
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const placeholder = join(backupDir, `manual-${stamp}.txt`);
  writeFileSync(
    placeholder,
    [
      "prod-seatbelt backup marker",
      `created: ${new Date().toISOString()}`,
      "No backup.command was configured.",
      "Replace this with a real dump or snapshot, then run:",
      `  prod-seatbelt backup --record <path>`,
      "",
    ].join("\n"),
    "utf8",
  );
  return recordBackup(loaded, placeholder, "record");
}
