import { claudeCodeAdapter } from "./claude-code.js";
import { codexAdapter } from "./codex.js";
import { cursorAdapter } from "./cursor.js";
const ADAPTERS = {
    "claude-code": claudeCodeAdapter,
    claude: claudeCodeAdapter,
    codex: codexAdapter,
    cursor: cursorAdapter,
};
export function getAdapter(id) {
    const adapter = ADAPTERS[id];
    if (!adapter) {
        throw new Error(`Unknown agent adapter '${id}'. Use claude-code, codex, or cursor.`);
    }
    return adapter;
}
export function listAdapters() {
    return ["claude-code", "codex", "cursor"];
}
export { claudeCodeAdapter, codexAdapter, cursorAdapter };
//# sourceMappingURL=index.js.map