import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { maskSecrets } from "../src/secrets.js";

describe("maskSecrets", () => {
  it("masks connection strings and tokens", () => {
    const masked = maskSecrets(
      "psql postgres://app:supersecret@db/app_production password=hunter2 ghp_abcdefghijklmnopqrstuvwxyz1234",
    );
    assert.equal(masked.includes("supersecret"), false);
    assert.equal(masked.includes("hunter2"), false);
    assert.equal(masked.includes("ghp_abcdefghijklmnopqrstuvwxyz1234"), false);
    assert.match(masked, /\*\*\*\*\*\*\*\*/);
  });
});
