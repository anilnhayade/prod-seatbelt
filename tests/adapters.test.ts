import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runHook } from "../src/hook.js";
import { laptop, makeProject, withBackup } from "./helpers.js";

describe("agent adapters", () => {
  it("claude-code denies DROP via PreToolUse JSON", async () => {
    const { dir } = makeProject();
    const payload = {
      hook_event_name: "PreToolUse",
      cwd: dir,
      tool_name: "Bash",
      tool_input: { command: `ssh prod.example.test psql -d app_production -c "DROP TABLE users"` },
    };
    const result = await runHook("claude-code", "pre", JSON.stringify(payload));
    const body = JSON.parse(result.stdout) as {
      hookSpecificOutput: { permissionDecision: string; permissionDecisionReason: string };
    };
    assert.equal(body.hookSpecificOutput.permissionDecision, "deny");
    assert.match(body.hookSpecificOutput.permissionDecisionReason, /DROP|destructive|prod-seatbelt/i);
  });

  it("claude-code asks before a backed-up live write", async () => {
    const { dir, livePath } = makeProject();
    withBackup(dir);
    const payload = {
      cwd: dir,
      tool_name: "Bash",
      tool_input: { command: `touch ${livePath}/index.html` },
    };
    const result = await runHook("claude-code", "pre", JSON.stringify(payload));
    const body = JSON.parse(result.stdout) as { hookSpecificOutput: { permissionDecision: string } };
    assert.equal(body.hookSpecificOutput.permissionDecision, "ask");
  });

  it("codex denies risky live writes because ask is unsupported", async () => {
    const { dir, livePath } = makeProject();
    withBackup(dir);
    const payload = {
      hook_event_name: "PreToolUse",
      cwd: dir,
      tool_name: "Bash",
      tool_input: { command: `touch ${livePath}/index.html` },
      permission_mode: "default",
    };
    const result = await runHook("codex", "pre", JSON.stringify(payload));
    const body = JSON.parse(result.stdout) as { hookSpecificOutput: { permissionDecision: string } };
    assert.equal(body.hookSpecificOutput.permissionDecision, "deny");
  });

  it("cursor beforeShellExecution asks for a backed-up live write", async () => {
    const { dir, livePath } = makeProject();
    withBackup(dir);
    const payload = {
      command: `touch ${livePath}/index.html`,
      cwd: dir,
      sandbox: false,
    };
    const result = await runHook("cursor", "pre", JSON.stringify(payload));
    const body = JSON.parse(result.stdout) as { permission: string; user_message: string };
    assert.equal(body.permission, "ask");
    assert.match(body.user_message, /approval|backup|prod-seatbelt/i);
  });

  it("cursor denies destructive live commands", async () => {
    const { dir, livePath } = makeProject();
    const payload = { command: `rm -rf ${livePath}`, cwd: dir, sandbox: false };
    const result = await runHook("cursor", "pre", JSON.stringify(payload));
    const body = JSON.parse(result.stdout) as { permission: string };
    assert.equal(body.permission, "deny");
  });

  it("post hooks run verification after a live change", async () => {
    const { dir, livePath } = makeProject();
    const payload = {
      cwd: dir,
      tool_name: "Bash",
      tool_input: { command: `touch ${livePath}/index.html` },
      tool_response: { stdout: "" },
    };
    const result = await runHook("claude-code", "post", JSON.stringify(payload));
    const body = JSON.parse(result.stdout) as { hookSpecificOutput: { additionalContext: string } };
    assert.match(body.hookSpecificOutput.additionalContext, /verification|rollback/i);
  });

  it("fail-closes invalid JSON when a config exists", async () => {
    const { dir } = makeProject();
    const original = process.cwd();
    process.chdir(dir);
    try {
      const result = await runHook("cursor", "pre", "{not json");
      const body = JSON.parse(result.stdout) as { permission: string };
      assert.equal(body.permission, "deny");
    } finally {
      process.chdir(original);
    }
  });
});

void laptop;
