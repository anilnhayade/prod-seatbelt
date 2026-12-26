import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

export interface DetectedAgents {
  claude: boolean;
  codex: boolean;
  cursor: boolean;
}

function onPath(bin: string): boolean {
  const result = spawnSync(process.platform === "win32" ? "where" : "which", [bin], {
    encoding: "utf8",
  });
  return result.status === 0;
}

export function detectAgents(cwd = process.cwd()): DetectedAgents {
  const home = homedir();
  return {
    claude: onPath("claude") || existsSync(join(home, ".claude")) || existsSync(join(cwd, ".claude")),
    codex: onPath("codex") || existsSync(join(home, ".codex")) || existsSync(join(cwd, ".codex")),
    cursor:
      onPath("cursor") ||
      onPath("cursor-agent") ||
      existsSync(join(home, ".cursor")) ||
      existsSync(join(cwd, ".cursor")),
  };
}
