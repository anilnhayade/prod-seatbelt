import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { evaluate } from "../src/decide.js";
import { laptop, makeProject } from "./helpers.js";

describe("audit log", () => {
  it("masks secrets in the audit log", () => {
    const { dir } = makeProject();
    evaluate({
      command: "psql postgres://app:supersecret@127.0.0.1/app_production -c 'SELECT 1'",
      cwd: dir,
      ...laptop,
    });
    const log = readFileSync(join(dir, ".seatbelt", "audit.jsonl"), "utf8");
    assert.equal(log.includes("supersecret"), false);
    assert.match(log, /app_production/);
  });
});
