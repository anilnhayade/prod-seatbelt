import { createHash } from "node:crypto";

export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

export function commandHash(command: string, cwd: string): string {
  return sha256(`${cwd}\n${command.trim()}`);
}

export function shortId(prefix: string, seed: string): string {
  return `${prefix}_${sha256(seed).slice(0, 10)}`;
}
