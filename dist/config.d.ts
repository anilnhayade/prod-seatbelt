import { type LoadedConfig, type SeatbeltConfig } from "./types.js";
export declare function defaultConfig(): SeatbeltConfig;
export declare function parseConfigObject(raw: unknown): SeatbeltConfig;
export declare function findConfigPath(startDir: string): string | undefined;
export declare function loadConfig(startDir: string): LoadedConfig | undefined;
export declare function starterConfigYaml(): string;
//# sourceMappingURL=config.d.ts.map