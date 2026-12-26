import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { main } from "../src/cli/main.js";
import { runInit } from "../src/cli/init.js";
import { runDemo } from "../src/cli/demo.js";

describe("cli", () => {
  it("init writes config and all adapters", () => {
    const dir = mkdtempSync(join(tmpdir(), "prod-seatbelt-init-"));
    const result = runInit({ cwd: dir, all: true });
    assert.deepEqual(result.agents.sort(), ["claude-code", "codex", "cursor"]);
    assert.equal(existsSync(join(dir, "seatbelt.yml")), true);
    assert.equal(existsSync(join(dir, ".claude", "settings.json")), true);
    assert.equal(existsSync(join(dir, ".codex", "hooks.json")), true);
    assert.equal(existsSync(join(dir, ".cursor", "hooks.json")), true);
    assert.equal(existsSync(join(dir, ".cursor", "rules", "prod-seatbelt.mdc")), true);
    const cursor = JSON.parse(readFileSync(join(dir, ".cursor", "hooks.json"), "utf8")) as {
      hooks: { beforeShellExecution: Array<{ failClosed: boolean }> };
    };
    assert.equal(cursor.hooks.beforeShellExecution[0]?.failClosed, true);
  });

  it("help exits 0", async () => {
    const code = await main(["--help"]);
    assert.equal(code, 0);
  });

  it("prints the package version", async () => {
    const code = await main(["--version"]);
    assert.equal(code, 0);
  });

  it("demo completes", () => {
    assert.equal(runDemo(), 0);
  });
});
