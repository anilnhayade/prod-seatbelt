import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { starterConfigYaml } from "../config.js";
import { detectAgents } from "./detect.js";
import {
  AGENTS_SNIPPET,
  CLAUDE_SKILL,
  CURSOR_RULE,
  HOOK_WRAPPER,
  claudeSettings,
  codexHooks,
  cursorHooks,
} from "./templates.js";

export interface InitOptions {
  cwd: string;
  claude?: boolean;
  codex?: boolean;
  cursor?: boolean;
  all?: boolean;
  force?: boolean;
}

export interface InitResult {
  written: string[];
  skipped: string[];
  agents: string[];
}

function writeFile(path: string, contents: string, written: string[], skipped: string[], force: boolean, mode?: number): void {
  mkdirSync(dirname(path), { recursive: true });
  if (existsSync(path) && !force) {
    skipped.push(path);
    return;
  }
  writeFileSync(path, contents, "utf8");
  if (mode) chmodSync(path, mode);
  written.push(path);
}

function mergeJson(path: string, incoming: unknown, written: string[], skipped: string[], force: boolean): void {
  mkdirSync(dirname(path), { recursive: true });
  if (!existsSync(path) || force) {
    writeFileSync(path, `${JSON.stringify(incoming, null, 2)}\n`, "utf8");
    written.push(path);
    return;
  }
  try {
    const current = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
    const next = incoming as Record<string, unknown>;
    const merged = { ...current, ...next };
    if (current.hooks && next.hooks && typeof current.hooks === "object" && typeof next.hooks === "object") {
      merged.hooks = { ...(current.hooks as object), ...(next.hooks as object) };
    }
    writeFileSync(path, `${JSON.stringify(merged, null, 2)}\n`, "utf8");
    written.push(path);
  } catch {
    skipped.push(path);
  }
}

function appendIfMissing(path: string, snippet: string, written: string[], skipped: string[]): void {
  if (existsSync(path)) {
    const current = readFileSync(path, "utf8");
    if (current.includes("prod-seatbelt")) {
      skipped.push(path);
      return;
    }
    writeFileSync(path, `${current.trimEnd()}\n\n${snippet}`, "utf8");
    written.push(path);
    return;
  }
  writeFileSync(path, snippet, "utf8");
  written.push(path);
}

function ensureGitignore(cwd: string, written: string[]): void {
  const path = join(cwd, ".gitignore");
  const block = "\n# prod-seatbelt local state\n.seatbelt/\n";
  if (existsSync(path)) {
    const current = readFileSync(path, "utf8");
    if (!current.includes(".seatbelt/")) {
      writeFileSync(path, `${current.trimEnd()}${block}`, "utf8");
      written.push(path);
    }
    return;
  }
  writeFileSync(path, block.trimStart(), "utf8");
  written.push(path);
}

export function selectAgents(options: InitOptions): { claude: boolean; codex: boolean; cursor: boolean } {
  if (options.all) return { claude: true, codex: true, cursor: true };
  if (options.claude || options.codex || options.cursor) {
    return {
      claude: Boolean(options.claude),
      codex: Boolean(options.codex),
      cursor: Boolean(options.cursor),
    };
  }
  const detected = detectAgents(options.cwd);
  if (!detected.claude && !detected.codex && !detected.cursor) {
    return { claude: true, codex: true, cursor: true };
  }
  return detected;
}

export function runInit(options: InitOptions): InitResult {
  const cwd = options.cwd;
  const selected = selectAgents(options);
  const written: string[] = [];
  const skipped: string[] = [];
  const force = Boolean(options.force);
  const agents: string[] = [];

  writeFile(join(cwd, "seatbelt.yml"), starterConfigYaml(), written, skipped, false);
  writeFile(join(cwd, ".seatbelt", "hook.sh"), HOOK_WRAPPER, written, skipped, force, 0o755);
  mkdirSync(join(cwd, ".seatbelt", "backups"), { recursive: true });
  ensureGitignore(cwd, written);

  if (selected.claude) {
    agents.push("claude-code");
    mergeJson(join(cwd, ".claude", "settings.json"), claudeSettings(), written, skipped, force);
    writeFile(join(cwd, ".claude", "skills", "safe-change", "SKILL.md"), CLAUDE_SKILL, written, skipped, force);
    appendIfMissing(join(cwd, "CLAUDE.md"), AGENTS_SNIPPET, written, skipped);
  }
  if (selected.codex) {
    agents.push("codex");
    mergeJson(join(cwd, ".codex", "hooks.json"), codexHooks(), written, skipped, force);
    appendIfMissing(join(cwd, "AGENTS.md"), AGENTS_SNIPPET, written, skipped);
  }
  if (selected.cursor) {
    agents.push("cursor");
    mergeJson(join(cwd, ".cursor", "hooks.json"), cursorHooks(), written, skipped, force);
    writeFile(join(cwd, ".cursor", "rules", "prod-seatbelt.mdc"), CURSOR_RULE, written, skipped, force);
    appendIfMissing(join(cwd, "AGENTS.md"), AGENTS_SNIPPET, written, skipped);
  }

  return { written, skipped, agents };
}
