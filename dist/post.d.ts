import type { AgentId } from "./types.js";
export interface PostChangeResult {
    ran: boolean;
    ok: boolean;
    message: string;
}
export declare function afterChange(opts: {
    command: string;
    cwd: string;
    agent?: AgentId;
    hostname?: string;
}): PostChangeResult;
//# sourceMappingURL=post.d.ts.map