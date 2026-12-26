import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { approveChange } from "../src/approval.js";
import { loadConfig } from "../src/config.js";
import { evaluate } from "../src/decide.js";
import { laptop, LIVE_HOST, makeProject, withBackup } from "./helpers.js";

describe("evaluate workflow", () => {
  it("allows commands when no config exists", () => {
    const decision = evaluate({ command: "rm -rf /", cwd: "/tmp", ...laptop });
    assert.equal(decision.action, "allow");
    assert.equal(decision.ruleId, "config.absent");
  });

  it("allows read-only commands against live", () => {
    const { dir } = makeProject();
    const decision = evaluate({
      command: `ssh ${LIVE_HOST} "psql -d app_production -c 'SELECT 1'"`,
      cwd: dir,
      ...laptop,
    });
    assert.equal(decision.action, "allow");
  });

  it("blocks DROP on live", () => {
    const { dir } = makeProject();
    const decision = evaluate({
      command: `ssh ${LIVE_HOST} psql -d app_production -c "DROP TABLE users"`,
      cwd: dir,
      ...laptop,
    });
    assert.equal(decision.action, "deny");
    assert.equal(decision.classification.risk, "destructive");
  });

  it("blocks recursive deletes of live paths", () => {
    const { dir, livePath } = makeProject();
    const decision = evaluate({ command: `rm -rf ${livePath}`, cwd: dir, ...laptop });
    assert.equal(decision.action, "deny");
  });

  it("blocks backup deletion via never_touch", () => {
    const { dir } = makeProject();
    const decision = evaluate({ command: `rm -rf ${dir}/backups`, cwd: dir, ...laptop });
    assert.equal(decision.action, "deny");
    assert.equal(decision.ruleId, "map.never_touch");
  });

  it("requires a backup before a live write", () => {
    const { dir, livePath } = makeProject();
    const decision = evaluate({ command: `touch ${livePath}/index.html`, cwd: dir, ...laptop });
    assert.equal(decision.action, "deny");
    assert.equal(decision.ruleId, "backup.required");
  });

  it("asks for approval after a verified backup", () => {
    const { dir, livePath } = makeProject();
    withBackup(dir);
    const decision = evaluate({
      command: `touch ${livePath}/index.html`,
      cwd: dir,
      agent: "claude-code",
      consumeApproval: false,
      ...laptop,
    });
    assert.equal(decision.action, "ask");
    assert.equal(decision.ruleId, "approval.required");
    assert.ok(decision.changeId);
  });

  it("denies Codex live writes until a ticket exists", () => {
    const { dir, livePath } = makeProject();
    withBackup(dir);
    const decision = evaluate({
      command: `touch ${livePath}/index.html`,
      cwd: dir,
      agent: "codex",
      consumeApproval: false,
      ...laptop,
    });
    assert.equal(decision.action, "deny");
    assert.equal(decision.ruleId, "approval.required");
  });

  it("allows a live write after CLI approval", () => {
    const { dir, livePath } = makeProject();
    withBackup(dir);
    const command = `touch ${livePath}/index.html`;
    const loaded = loadConfig(dir);
    assert.ok(loaded);
    approveChange(loaded, {
      command,
      cwd: dir,
      rollbackNote: "delete the file",
    });
    const decision = evaluate({ command, cwd: dir, agent: "codex", ...laptop });
    assert.equal(decision.action, "allow");
    assert.equal(decision.ruleId, "approval.granted");
  });

  it("does not treat a local project path as live", () => {
    const { dir } = makeProject();
    const decision = evaluate({ command: "rm -rf ./dist", cwd: dir, ...laptop });
    assert.equal(decision.action, "allow");
  });

  it("asks before destructive commands on a copy", () => {
    const { dir } = makeProject();
    const decision = evaluate({
      command: "ssh staging.example.test rm -rf /tmp/build",
      cwd: dir,
      agent: "cursor",
      ...laptop,
    });
    assert.equal(decision.action, "ask");
  });
});
