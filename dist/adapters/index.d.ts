import { claudeCodeAdapter } from "./claude-code.js";
import { codexAdapter } from "./codex.js";
import { cursorAdapter } from "./cursor.js";
import type { AgentAdapter } from "./types.js";
import type { AgentId } from "../types.js";
export declare function getAdapter(id: string): AgentAdapter;
export declare function listAdapters(): AgentId[];
export { claudeCodeAdapter, codexAdapter, cursorAdapter };
//# sourceMappingURL=index.d.ts.map