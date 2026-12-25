export interface InitOptions {
    cwd: string;
    claude?: boolean;
    codex?: boolean;
    cursor?: boolean;
    all?: boolean;
    force?: boolean;
}
export interface InitResult {
    written: string[];
    skipped: string[];
    agents: string[];
}
export declare function selectAgents(options: InitOptions): {
    claude: boolean;
    codex: boolean;
    cursor: boolean;
};
export declare function runInit(options: InitOptions): InitResult;
//# sourceMappingURL=init.d.ts.map