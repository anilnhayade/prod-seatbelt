import { claudeCodeAdapter } from "./claude-code.js";
import { codexAdapter } from "./codex.js";
import { cursorAdapter } from "./cursor.js";
import type { AgentAdapter } from "./types.js";
import type { AgentId } from "../types.js";

const ADAPTERS: Record<string, AgentAdapter> = {
  "claude-code": claudeCodeAdapter,
  claude: claudeCodeAdapter,
  codex: codexAdapter,
  cursor: cursorAdapter,
};

export function getAdapter(id: string): AgentAdapter {
  const adapter = ADAPTERS[id];
  if (!adapter) {
    throw new Error(`Unknown agent adapter '${id}'. Use claude-code, codex, or cursor.`);
  }
  return adapter;
}

export function listAdapters(): AgentId[] {
  return ["claude-code", "codex", "cursor"];
}

export { claudeCodeAdapter, codexAdapter, cursorAdapter };
