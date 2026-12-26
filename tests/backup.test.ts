import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { checkBackup, recordBackup } from "../src/backup.js";
import { loadConfig } from "../src/config.js";
import { makeProject } from "./helpers.js";

describe("backup gate", () => {
  it("fails when no backup exists", () => {
    const { dir } = makeProject();
    const loaded = loadConfig(dir);
    assert.ok(loaded);
    assert.equal(checkBackup(loaded).ok, false);
  });

  it("passes after a recorded backup", () => {
    const { dir } = makeProject();
    const path = join(dir, ".seatbelt", "backups", "dump.sql");
    writeFileSync(path, "dump\n", "utf8");
    const loaded = loadConfig(dir);
    assert.ok(loaded);
    recordBackup(loaded, path);
    const status = checkBackup(loaded);
    assert.equal(status.ok, true);
    assert.equal(status.path, path);
  });

  it("fails when the backup is too old", () => {
    const { dir } = makeProject();
    const path = join(dir, ".seatbelt", "backups", "dump.sql");
    writeFileSync(path, "dump\n", "utf8");
    const loaded = loadConfig(dir);
    assert.ok(loaded);
    recordBackup(loaded, path);
    const future = new Date(Date.now() + 48 * 60 * 60 * 1000);
    assert.equal(checkBackup(loaded, future).ok, false);
  });
});
