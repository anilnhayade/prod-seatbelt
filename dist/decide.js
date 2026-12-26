import { hostname as osHostname } from "node:os";
import { writeAudit } from "./audit.js";
import { checkBackup } from "./backup.js";
import { classifyCommand, matchesPattern } from "./classify.js";
import { loadConfig } from "./config.js";
import { consumeTicket, createPendingChange, findValidTicket } from "./approval.js";
import { matchTargets } from "./map.js";
import { flattenSegments, parseCommandLine } from "./parse.js";
import { maskSecrets } from "./secrets.js";
function emptyTargets() {
    return {
        live: false,
        copy: false,
        neverTouch: false,
        reasons: [],
        hosts: [],
        paths: [],
        databases: [],
        services: [],
    };
}
function rollbackHint(loaded, targets) {
    for (const service of targets.services) {
        const hint = loaded.config.rollback.hints[service];
        if (hint)
            return hint;
    }
    for (const db of targets.databases) {
        const hint = loaded.config.rollback.hints[db];
        if (hint)
            return hint;
    }
    return loaded.config.rollback.defaultNote;
}
function isChange(risk) {
    return risk === "write" || risk === "risky" || risk === "destructive";
}
function formatDecisionMessage(decision) {
    const lines = [
        `prod-seatbelt: ${decision.action.toUpperCase()}`,
        decision.reason,
        `command: ${maskSecrets(decision.command)}`,
        `risk: ${decision.risk} (${decision.classification.ruleId})`,
    ];
    if (decision.targets.reasons.length) {
        lines.push(`targets: ${decision.targets.reasons.join("; ")}`);
    }
    if (decision.backup) {
        lines.push(`backup: ${decision.backup.ok ? "ok" : "missing"} — ${decision.backup.reason}`);
    }
    if (decision.changeId) {
        lines.push(`change: ${decision.changeId}`);
    }
    lines.push(`rollback: ${decision.rollbackHint}`);
    if (decision.action === "ask") {
        lines.push("Approve in the agent prompt, or run:");
        lines.push(`  prod-seatbelt approve --id ${decision.changeId ?? "<id>"} --rollback "<how to undo>"`);
    }
    if (decision.action === "deny" && decision.ruleId === "approval.required") {
        lines.push("Codex cannot show a hook approval prompt. Approve from a terminal, then retry:");
        lines.push(`  prod-seatbelt approve --id ${decision.changeId ?? "<id>"} --rollback "<how to undo>"`);
    }
    const text = lines.join("\n");
    return { agentMessage: text, userMessage: text };
}
function finish(loaded, input, partial) {
    const messages = formatDecisionMessage(partial);
    const decision = { ...partial, ...messages };
    if (loaded) {
        writeAudit(loaded, {
            ts: (input.now ?? new Date()).toISOString(),
            agent: input.agent ?? "unknown",
            action: decision.action,
            ruleId: decision.ruleId,
            risk: decision.risk,
            command: decision.command,
            cwd: decision.cwd,
            reason: decision.reason,
            changeId: decision.changeId,
            targets: decision.targets.reasons,
        });
    }
    return decision;
}
export function evaluate(input) {
    const cwd = input.cwd || process.cwd();
    const command = input.command ?? "";
    let loaded;
    try {
        loaded = loadConfig(cwd);
    }
    catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return finish(undefined, input, {
            action: "deny",
            reason: `seatbelt config could not be loaded: ${reason}`,
            ruleId: "config.invalid",
            risk: "destructive",
            command,
            cwd,
            targets: emptyTargets(),
            classification: { risk: "destructive", ruleId: "config.invalid", reason },
            rollbackHint: "Fix seatbelt.yml before changing a mapped system.",
        });
    }
    if (!loaded) {
        return {
            action: "allow",
            reason: "No seatbelt.yml found; prod-seatbelt is inactive in this directory.",
            ruleId: "config.absent",
            risk: "read",
            command,
            cwd,
            targets: emptyTargets(),
            classification: { risk: "read", ruleId: "config.absent", reason: "inactive" },
            rollbackHint: "",
            agentMessage: "",
            userMessage: "",
        };
    }
    const now = input.now ?? new Date();
    const segments = parseCommandLine(command);
    const classification = classifyCommand(segments, command);
    const targets = matchTargets(loaded.config, command, cwd, segments, input.hostname ?? osHostname());
    const hint = rollbackHint(loaded, targets);
    if (input.filePath) {
        const fileTargets = matchTargets(loaded.config, input.filePath, cwd, [], input.hostname ?? osHostname());
        if (fileTargets.neverTouch) {
            return finish(loaded, input, {
                action: "deny",
                reason: `Refusing to edit never_touch path ${input.filePath}`,
                ruleId: "map.never_touch",
                risk: "destructive",
                command: command || input.filePath,
                cwd,
                targets: fileTargets,
                classification: { risk: "destructive", ruleId: "map.never_touch", reason: "never_touch" },
                rollbackHint: hint,
            });
        }
        if (fileTargets.live) {
            targets.live = true;
            targets.reasons.push(...fileTargets.reasons);
            targets.paths.push(...fileTargets.paths);
        }
    }
    for (const pattern of loaded.config.rules.allow) {
        if (matchesPattern(command, pattern)) {
            return finish(loaded, input, {
                action: "allow",
                reason: `Allowed by rules.allow pattern: ${pattern}`,
                ruleId: "rules.allow",
                risk: classification.risk,
                command,
                cwd,
                targets,
                classification,
                rollbackHint: hint,
            });
        }
    }
    for (const pattern of loaded.config.rules.block) {
        if (matchesPattern(command, pattern) && (targets.live || targets.neverTouch)) {
            return finish(loaded, input, {
                action: "deny",
                reason: `Blocked by rules.block pattern: ${pattern}`,
                ruleId: "rules.block",
                risk: "destructive",
                command,
                cwd,
                targets,
                classification,
                rollbackHint: hint,
            });
        }
    }
    if (targets.neverTouch && isChange(classification.risk)) {
        return finish(loaded, input, {
            action: "deny",
            reason: "This change touches a never_touch path (backups, certificates, or keys).",
            ruleId: "map.never_touch",
            risk: "destructive",
            command,
            cwd,
            targets,
            classification,
            rollbackHint: hint,
        });
    }
    const unparsed = flattenSegments(segments).some((segment) => segment.unparsed);
    if (unparsed && loaded.config.failClosedOnLive && (targets.live || targets.neverTouch) && classification.risk !== "read") {
        return finish(loaded, input, {
            action: "deny",
            reason: "Command could not be parsed safely and it targets a live environment. Rewrite it as a simple command.",
            ruleId: "parse.fail_closed",
            risk: classification.risk,
            command,
            cwd,
            targets,
            classification,
            rollbackHint: hint,
        });
    }
    if (targets.live && classification.risk === "destructive") {
        return finish(loaded, input, {
            action: "deny",
            reason: classification.reason,
            ruleId: classification.ruleId,
            risk: "destructive",
            command,
            cwd,
            targets,
            classification,
            rollbackHint: classification.safer ?? hint,
        });
    }
    const needsWorkflow = (targets.live || targets.neverTouch) && isChange(classification.risk);
    if (!needsWorkflow) {
        if (targets.copy && classification.risk === "destructive") {
            const pending = createPendingChange(loaded, {
                command,
                cwd,
                risk: classification.risk,
                targets: targets.reasons,
                rollbackHint: hint,
                status: "pending_approval",
                now,
            });
            return finish(loaded, input, {
                action: "ask",
                reason: `Destructive command on a copy environment: ${classification.reason}`,
                ruleId: classification.ruleId,
                risk: classification.risk,
                changeId: pending.id,
                command,
                cwd,
                targets,
                classification,
                rollbackHint: hint,
            });
        }
        return finish(loaded, input, {
            action: "allow",
            reason: targets.live ? "Read-only command against a live target." : "Command does not target a live environment.",
            ruleId: classification.ruleId,
            risk: classification.risk,
            command,
            cwd,
            targets,
            classification,
            rollbackHint: hint,
        });
    }
    const backup = checkBackup(loaded, now);
    if (!backup.ok) {
        return finish(loaded, input, {
            action: "deny",
            reason: `Backup gate: ${backup.reason}`,
            ruleId: "backup.required",
            risk: classification.risk,
            command,
            cwd,
            targets,
            classification,
            backup,
            rollbackHint: hint,
        });
    }
    const ticket = findValidTicket(loaded, command, cwd, now);
    if (ticket) {
        if (input.consumeApproval !== false) {
            consumeTicket(loaded, ticket.id);
        }
        return finish(loaded, input, {
            action: "allow",
            reason: `Approved change ${ticket.id}. Rollback note: ${ticket.rollbackNote}`,
            ruleId: "approval.granted",
            risk: classification.risk,
            changeId: ticket.id,
            command,
            cwd,
            targets,
            classification,
            backup,
            rollbackHint: ticket.rollbackNote,
        });
    }
    const pending = createPendingChange(loaded, {
        command,
        cwd,
        risk: classification.risk,
        targets: targets.reasons,
        rollbackHint: hint,
        status: "pending_approval",
        now,
    });
    const needsApproval = loaded.config.approval.requiredFor.includes(classification.risk) || classification.risk === "write" || classification.risk === "risky";
    if (needsApproval) {
        const codex = input.agent === "codex";
        return finish(loaded, input, {
            action: codex ? "deny" : "ask",
            reason: `Live change requires human approval. ${classification.reason}`,
            ruleId: "approval.required",
            risk: classification.risk,
            changeId: pending.id,
            command,
            cwd,
            targets,
            classification,
            backup,
            rollbackHint: hint,
        });
    }
    return finish(loaded, input, {
        action: "allow",
        reason: "Live change passed map and backup gates.",
        ruleId: "workflow.allow",
        risk: classification.risk,
        changeId: pending.id,
        command,
        cwd,
        targets,
        classification,
        backup,
        rollbackHint: hint,
    });
}
export function evaluateFileEdit(input) {
    const command = input.command || `edit ${input.filePath}`;
    return evaluate({
        ...input,
        command,
        filePath: input.filePath,
    });
}
//# sourceMappingURL=decide.js.map