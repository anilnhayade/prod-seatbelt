import type { AgentId, Decision } from "../types.js";
export type HookPhase = "pre" | "post";
export interface AdapterResult {
    stdout: string;
    stderr: string;
    exitCode: number;
}
export interface NormalizedHook {
    agent: AgentId;
    phase: HookPhase;
    command?: string;
    cwd: string;
    filePath?: string;
    toolName?: string;
    raw: unknown;
}
export interface AgentAdapter {
    id: AgentId;
    parse(payload: unknown, phase: HookPhase): NormalizedHook;
    renderPre(decision: Decision): AdapterResult;
    renderPost(message: string, ok: boolean): AdapterResult;
}
//# sourceMappingURL=types.d.ts.map