import { afterChange } from "./post.js";
import { evaluate, evaluateFileEdit } from "./decide.js";
import { getAdapter } from "./adapters/index.js";
import { loadConfig } from "./config.js";
async function readStdin() {
    const chunks = [];
    for await (const chunk of process.stdin) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks).toString("utf8");
}
function failClosed(agent, phase, reason, cwd) {
    try {
        const loaded = loadConfig(cwd);
        if (!loaded) {
            return { stdout: "", stderr: "", exitCode: 0 };
        }
    }
    catch {
        // Invalid config is treated as fail-closed below.
    }
    const adapter = getAdapter(agent);
    if (phase === "post") {
        return adapter.renderPost(`prod-seatbelt hook error: ${reason}`, false);
    }
    return adapter.renderPre({
        action: "deny",
        reason,
        ruleId: "hook.error",
        risk: "destructive",
        command: "",
        cwd,
        targets: {
            live: true,
            copy: false,
            neverTouch: false,
            reasons: ["hook error"],
            hosts: [],
            paths: [],
            databases: [],
            services: [],
        },
        classification: { risk: "destructive", ruleId: "hook.error", reason },
        rollbackHint: "Fix the hook error before retrying a live change.",
        agentMessage: `prod-seatbelt hook error: ${reason}`,
        userMessage: `prod-seatbelt hook error: ${reason}`,
    });
}
export async function runHook(agent, phase, stdinText) {
    const adapter = getAdapter(agent);
    const rawText = stdinText ?? (await readStdin());
    let payload = {};
    try {
        payload = rawText.trim() ? JSON.parse(rawText) : {};
    }
    catch {
        return failClosed(adapter.id, phase, "Hook input was not valid JSON", process.cwd());
    }
    try {
        const normalized = adapter.parse(payload, phase);
        if (phase === "post") {
            const command = normalized.command ?? (normalized.filePath ? `edit ${normalized.filePath}` : "");
            const result = afterChange({
                command,
                cwd: normalized.cwd,
                agent: adapter.id,
            });
            return adapter.renderPost(result.message, result.ok);
        }
        if (normalized.filePath && !normalized.command) {
            const decision = evaluateFileEdit({
                command: `edit ${normalized.filePath}`,
                cwd: normalized.cwd,
                filePath: normalized.filePath,
                agent: adapter.id,
                toolName: normalized.toolName,
            });
            // Cursor preToolUse accepts "ask" in the schema but does not enforce it.
            if (adapter.id === "cursor" && decision.action === "ask") {
                return adapter.renderPre({
                    ...decision,
                    action: "deny",
                    reason: `${decision.reason} Cursor cannot ask on this tool path; approve from a terminal first.`,
                    agentMessage: `${decision.agentMessage}\nCursor cannot ask on Write/Delete. Run prod-seatbelt approve, then retry.`,
                    userMessage: `${decision.userMessage}\nCursor cannot ask on Write/Delete. Run prod-seatbelt approve, then retry.`,
                });
            }
            return adapter.renderPre(decision);
        }
        if (!normalized.command) {
            return adapter.renderPre({
                action: "allow",
                reason: "No command to inspect",
                ruleId: "hook.empty",
                risk: "read",
                command: "",
                cwd: normalized.cwd,
                targets: {
                    live: false,
                    copy: false,
                    neverTouch: false,
                    reasons: [],
                    hosts: [],
                    paths: [],
                    databases: [],
                    services: [],
                },
                classification: { risk: "read", ruleId: "hook.empty", reason: "empty" },
                rollbackHint: "",
                agentMessage: "",
                userMessage: "",
            });
        }
        const decision = evaluate({
            command: normalized.command,
            cwd: normalized.cwd,
            agent: adapter.id,
            toolName: normalized.toolName,
            filePath: normalized.filePath,
        });
        return adapter.renderPre(decision);
    }
    catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        const cwd = typeof payload === "object" && payload && "cwd" in payload ? String(payload.cwd ?? process.cwd()) : process.cwd();
        return failClosed(adapter.id, phase, reason, cwd);
    }
}
//# sourceMappingURL=hook.js.map