import { createHash } from "node:crypto";
export function sha256(input) {
    return createHash("sha256").update(input).digest("hex");
}
export function commandHash(command, cwd) {
    return sha256(`${cwd}\n${command.trim()}`);
}
export function shortId(prefix, seed) {
    return `${prefix}_${sha256(seed).slice(0, 10)}`;
}
//# sourceMappingURL=hash.js.map