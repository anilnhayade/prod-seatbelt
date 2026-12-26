import type { Decision, EvaluateInput } from "./types.js";
export declare function evaluate(input: EvaluateInput): Decision;
export declare function evaluateFileEdit(input: EvaluateInput & {
    filePath: string;
}): Decision;
//# sourceMappingURL=decide.d.ts.map