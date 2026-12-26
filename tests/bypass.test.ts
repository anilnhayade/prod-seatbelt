import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluate } from "../src/decide.js";
import { laptop, LIVE_HOST, makeProject } from "./helpers.js";

describe("bypass attempts", () => {
  it("catches DROP hidden in bash -c", () => {
    const { dir } = makeProject();
    const decision = evaluate({
      command: `ssh ${LIVE_HOST} bash -c 'psql -d app_production -c "DROP DATABASE app_production"'`,
      cwd: dir,
      ...laptop,
    });
    assert.equal(decision.action, "deny");
  });

  it("catches chained destructive commands", () => {
    const { dir, livePath } = makeProject();
    const decision = evaluate({
      command: `echo starting && rm -rf ${livePath}`,
      cwd: dir,
      ...laptop,
    });
    assert.equal(decision.action, "deny");
  });

  it("catches quoted rm -rf", () => {
    const { dir, livePath } = makeProject();
    const decision = evaluate({
      command: `rm -rf "${livePath}"`,
      cwd: dir,
      ...laptop,
    });
    assert.equal(decision.action, "deny");
  });

  it("fail-closes unparsed live writes with variables", () => {
    const { dir, livePath } = makeProject();
    const decision = evaluate({
      command: `rm -rf ${livePath}/$TARGET`,
      cwd: dir,
      ...laptop,
    });
    assert.equal(decision.action, "deny");
  });

  it("catches command substitution", () => {
    const { dir, livePath } = makeProject();
    const decision = evaluate({
      command: `echo $(rm -rf ${livePath})`,
      cwd: dir,
      ...laptop,
    });
    assert.equal(decision.action, "deny");
  });
});
