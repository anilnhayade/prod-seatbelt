export type EnvironmentRole = "live" | "copy" | "other";
export type RiskLevel = "read" | "write" | "risky" | "destructive";
export type DecisionAction = "allow" | "ask" | "deny";
export type AgentId = "claude-code" | "codex" | "cursor" | "cli" | "unknown";
export interface EnvironmentConfig {
    role: EnvironmentRole;
    hosts: string[];
    paths: string[];
    services: string[];
    databases: string[];
}
export interface BackupConfig {
    maxAgeMs: number;
    directories: string[];
    marker: string;
    command?: string;
}
export interface ApprovalConfig {
    ttlMs: number;
    requiredFor: RiskLevel[];
}
export interface VerifyCheck {
    name: string;
    command: string;
    expect?: string;
    timeoutMs: number;
}
export interface VerifyConfig {
    checks: VerifyCheck[];
    runAfterChange: boolean;
}
export interface RollbackConfig {
    defaultNote: string;
    hints: Record<string, string>;
}
export interface RulesConfig {
    block: string[];
    allow: string[];
}
export interface AuditConfig {
    path: string;
    maskSecrets: boolean;
}
export interface SeatbeltConfig {
    version: number;
    environments: Record<string, EnvironmentConfig>;
    neverTouch: string[];
    backup: BackupConfig;
    approval: ApprovalConfig;
    verify: VerifyConfig;
    rollback: RollbackConfig;
    rules: RulesConfig;
    audit: AuditConfig;
    failClosedOnLive: boolean;
    protectLocalProdPaths: boolean;
}
export interface LoadedConfig {
    config: SeatbeltConfig;
    configPath: string;
    rootDir: string;
    stateDir: string;
}
export interface ParsedSegment {
    raw: string;
    argv: string[];
    binary: string;
    remoteHost?: string;
    nested: ParsedSegment[];
    unparsed: boolean;
    unparsedReason?: string;
}
export interface Classification {
    risk: RiskLevel;
    ruleId: string;
    reason: string;
    safer?: string;
}
export interface TargetMatch {
    live: boolean;
    copy: boolean;
    neverTouch: boolean;
    environment?: string;
    reasons: string[];
    hosts: string[];
    paths: string[];
    databases: string[];
    services: string[];
}
export interface BackupStatus {
    ok: boolean;
    reason: string;
    path?: string;
    ageMs?: number;
    recordedAt?: string;
}
export interface ApprovalTicket {
    id: string;
    commandHash: string;
    command: string;
    cwd: string;
    createdAt: string;
    expiresAt: string;
    rollbackNote: string;
    approvedBy: string;
}
export interface PendingChange {
    id: string;
    command: string;
    commandHash: string;
    cwd: string;
    createdAt: string;
    risk: RiskLevel;
    targets: string[];
    rollbackHint: string;
    status: "pending_approval" | "approved" | "executed" | "verified" | "failed_verify";
    rollbackNote?: string;
}
export interface Decision {
    action: DecisionAction;
    reason: string;
    ruleId: string;
    risk: RiskLevel;
    changeId?: string;
    command: string;
    cwd: string;
    targets: TargetMatch;
    classification: Classification;
    backup?: BackupStatus;
    rollbackHint: string;
    agentMessage: string;
    userMessage: string;
}
export interface EvaluateInput {
    command: string;
    cwd: string;
    agent?: AgentId;
    filePath?: string;
    toolName?: string;
    now?: Date;
    hostname?: string;
    consumeApproval?: boolean;
}
export interface AuditEvent {
    ts: string;
    agent: AgentId;
    action: DecisionAction | "verify" | "backup" | "approve" | "rollback" | "post";
    ruleId: string;
    risk: RiskLevel | "n/a";
    command: string;
    cwd: string;
    reason: string;
    changeId?: string;
    targets?: string[];
}
export interface VerifyResult {
    name: string;
    ok: boolean;
    output: string;
    expect?: string;
}
export declare const DEFAULT_MAX_AGE_MS: number;
export declare const DEFAULT_APPROVAL_TTL_MS: number;
//# sourceMappingURL=types.d.ts.map