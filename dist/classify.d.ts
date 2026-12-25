import type { Classification, ParsedSegment } from "./types.js";
export declare function classifySegment(segment: ParsedSegment): Classification;
export declare function classifyCommand(segments: ParsedSegment[], raw: string): Classification;
export declare function matchesPattern(command: string, pattern: string): boolean;
//# sourceMappingURL=classify.d.ts.map