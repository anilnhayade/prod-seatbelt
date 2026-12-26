import { writeAudit } from "./audit.js";
import { markExecuted, markVerified } from "./approval.js";
import { loadConfig } from "./config.js";
import { classifyCommand } from "./classify.js";
import { matchTargets } from "./map.js";
import { parseCommandLine } from "./parse.js";
import { formatVerify, runVerify } from "./verify.js";
import type { AgentId } from "./types.js";

export interface PostChangeResult {
  ran: boolean;
  ok: boolean;
  message: string;
}

export function afterChange(opts: {
  command: string;
  cwd: string;
  agent?: AgentId;
  hostname?: string;
}): PostChangeResult {
  const loaded = loadConfig(opts.cwd);
  if (!loaded) {
    return { ran: false, ok: true, message: "" };
  }
  const segments = parseCommandLine(opts.command);
  const classification = classifyCommand(segments, opts.command);
  const targets = matchTargets(loaded.config, opts.command, opts.cwd, segments, opts.hostname);
  const change = markExecuted(loaded, opts.command, opts.cwd);

  if (!(targets.live || targets.copy) || classification.risk === "read") {
    writeAudit(loaded, {
      ts: new Date().toISOString(),
      agent: opts.agent ?? "unknown",
      action: "post",
      ruleId: "post.skip",
      risk: classification.risk,
      command: opts.command,
      cwd: opts.cwd,
      reason: "No post-change verification needed",
      changeId: change?.id,
    });
    return { ran: false, ok: true, message: "" };
  }

  const results = loaded.config.verify.runAfterChange ? runVerify(loaded) : [];
  const ok = results.every((result) => result.ok);
  if (change) markVerified(loaded, change.id, ok || results.length === 0);
  const rollback = change?.rollbackNote || change?.rollbackHint || loaded.config.rollback.defaultNote;
  const message = [
    ok || results.length === 0
      ? "prod-seatbelt: post-change verification finished."
      : "prod-seatbelt: post-change verification FAILED. Roll back before continuing.",
    formatVerify(results),
    `rollback: ${rollback}`,
    change ? `change: ${change.id}` : "",
    "Record the rollback path with: prod-seatbelt rollback --note \"...\"",
  ]
    .filter(Boolean)
    .join("\n");

  writeAudit(loaded, {
    ts: new Date().toISOString(),
    agent: opts.agent ?? "unknown",
    action: "verify",
    ruleId: ok ? "verify.pass" : "verify.fail",
    risk: classification.risk,
    command: opts.command,
    cwd: opts.cwd,
    reason: message,
    changeId: change?.id,
    targets: targets.reasons,
  });

  return { ran: true, ok: ok || results.length === 0, message };
}
