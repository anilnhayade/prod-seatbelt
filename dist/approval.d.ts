import type { ApprovalTicket, LoadedConfig, PendingChange } from "./types.js";
export declare function loadTickets(loaded: LoadedConfig): ApprovalTicket[];
export declare function loadChanges(loaded: LoadedConfig): PendingChange[];
export declare function findValidTicket(loaded: LoadedConfig, command: string, cwd: string, now?: Date): ApprovalTicket | undefined;
export declare function consumeTicket(loaded: LoadedConfig, ticketId: string): void;
export declare function createPendingChange(loaded: LoadedConfig, input: Omit<PendingChange, "id" | "createdAt" | "commandHash"> & {
    now?: Date;
}): PendingChange;
export declare function approveChange(loaded: LoadedConfig, opts: {
    id?: string;
    command?: string;
    cwd: string;
    rollbackNote: string;
    approvedBy?: string;
    now?: Date;
}): ApprovalTicket;
export declare function markExecuted(loaded: LoadedConfig, command: string, cwd: string): PendingChange | undefined;
export declare function recordRollbackNote(loaded: LoadedConfig, note: string, id?: string): PendingChange;
export declare function markVerified(loaded: LoadedConfig, changeId: string, ok: boolean): void;
//# sourceMappingURL=approval.d.ts.map