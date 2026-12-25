import type { AuditEvent, LoadedConfig } from "./types.js";
export declare function auditFile(loaded: LoadedConfig): string;
export declare function writeAudit(loaded: LoadedConfig, event: AuditEvent): void;
export declare function readAudit(loaded: LoadedConfig, limit?: number): AuditEvent[];
//# sourceMappingURL=audit.d.ts.map