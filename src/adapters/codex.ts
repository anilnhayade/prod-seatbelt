import type { Decision } from "../types.js";
import type { AdapterResult, AgentAdapter, HookPhase, NormalizedHook } from "./types.js";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export const codexAdapter: AgentAdapter = {
  id: "codex",
  parse(payload: unknown, phase: HookPhase): NormalizedHook {
    const obj = asRecord(payload);
    const toolInput = asRecord(obj.tool_input);
    const command = typeof toolInput.command === "string" ? toolInput.command : undefined;
    return {
      agent: "codex",
      phase,
      command,
      cwd: String(obj.cwd ?? process.cwd()),
      filePath: undefined,
      toolName: typeof obj.tool_name === "string" ? obj.tool_name : undefined,
      raw: payload,
    };
  },
  renderPre(decision: Decision): AdapterResult {
    if (decision.action === "allow") {
      return { stdout: "", stderr: "", exitCode: 0 };
    }
    // Codex currently treats permissionDecision "ask" as a hook failure and continues the tool call.
    // Risky live changes are therefore denied until `prod-seatbelt approve` records a ticket.
    return {
      stdout: JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "deny",
          permissionDecisionReason: decision.agentMessage || decision.reason,
        },
      }),
      stderr: decision.userMessage || decision.reason,
      exitCode: 0,
    };
  },
  renderPost(message: string, ok: boolean): AdapterResult {
    if (!message) {
      return { stdout: "", stderr: "", exitCode: 0 };
    }
    return {
      stdout: JSON.stringify({
        decision: ok ? undefined : "block",
        reason: ok ? undefined : message,
        hookSpecificOutput: {
          hookEventName: "PostToolUse",
          additionalContext: message,
        },
      }),
      stderr: "",
      exitCode: 0,
    };
  },
};
