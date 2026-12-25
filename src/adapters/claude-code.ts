import type { Decision } from "../types.js";
import type { AdapterResult, AgentAdapter, HookPhase, NormalizedHook } from "./types.js";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export const claudeCodeAdapter: AgentAdapter = {
  id: "claude-code",
  parse(payload: unknown, phase: HookPhase): NormalizedHook {
    const obj = asRecord(payload);
    const toolInput = asRecord(obj.tool_input);
    const command = typeof toolInput.command === "string" ? toolInput.command : undefined;
    const filePath = typeof toolInput.file_path === "string" ? toolInput.file_path : undefined;
    return {
      agent: "claude-code",
      phase,
      command,
      cwd: String(obj.cwd ?? process.cwd()),
      filePath,
      toolName: typeof obj.tool_name === "string" ? obj.tool_name : undefined,
      raw: payload,
    };
  },
  renderPre(decision: Decision): AdapterResult {
    const permissionDecision = decision.action === "allow" ? "allow" : decision.action === "ask" ? "ask" : "deny";
    return {
      stdout: JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision,
          permissionDecisionReason: decision.userMessage || decision.reason,
        },
      }),
      stderr: "",
      exitCode: 0,
    };
  },
  renderPost(message: string, ok: boolean): AdapterResult {
    if (!message) {
      return { stdout: "", stderr: "", exitCode: 0 };
    }
    return {
      stdout: JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PostToolUse",
          additionalContext: message,
        },
        decision: ok ? undefined : "block",
        reason: ok ? undefined : message,
      }),
      stderr: "",
      exitCode: 0,
    };
  },
};
