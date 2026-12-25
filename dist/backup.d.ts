import type { BackupStatus, LoadedConfig } from "./types.js";
export interface BackupMarker {
    recordedAt: string;
    path: string;
    sha256?: string;
    source: "command" | "record" | "scan";
}
export declare function checkBackup(loaded: LoadedConfig, now?: Date): BackupStatus;
export declare function recordBackup(loaded: LoadedConfig, backupPath: string, source?: BackupMarker["source"]): BackupMarker;
export declare function runBackup(loaded: LoadedConfig): BackupMarker;
//# sourceMappingURL=backup.d.ts.map