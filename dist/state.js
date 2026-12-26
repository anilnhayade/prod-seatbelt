import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
export function ensureDir(path) {
    mkdirSync(path, { recursive: true });
}
export function readJson(path, fallback) {
    if (!existsSync(path))
        return fallback;
    try {
        return JSON.parse(readFileSync(path, "utf8"));
    }
    catch {
        return fallback;
    }
}
export function writeJson(path, value) {
    ensureDir(dirname(path));
    writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}
export function statePath(stateDir, name) {
    return join(stateDir, name);
}
//# sourceMappingURL=state.js.map