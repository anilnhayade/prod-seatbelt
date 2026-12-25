import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadConfig, parseConfigObject } from "../src/config.js";
import { parseDuration } from "../src/duration.js";
import { makeProject } from "./helpers.js";

describe("config", () => {
  it("parses durations", () => {
    assert.equal(parseDuration("24h", 0), 24 * 60 * 60 * 1000);
    assert.equal(parseDuration("15m", 0), 15 * 60 * 1000);
  });

  it("loads seatbelt.yml", () => {
    const { dir } = makeProject();
    const loaded = loadConfig(dir);
    assert.ok(loaded);
    assert.equal(loaded.config.environments.live?.role, "live");
    assert.equal(loaded.config.backup.maxAgeMs, 24 * 60 * 60 * 1000);
  });

  it("normalizes production role aliases", () => {
    const config = parseConfigObject({
      environments: { prod: { role: "production", hosts: ["a"] } },
    });
    assert.equal(config.environments.prod?.role, "live");
  });
});
