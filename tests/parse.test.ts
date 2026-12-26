import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { collectRemoteHosts, flattenSegments, parseCommandLine } from "../src/parse.js";

describe("parseCommandLine", () => {
  it("splits chained commands", () => {
    const segments = parseCommandLine("npm test && rm -rf /var/www/app");
    assert.equal(segments.length, 2);
    assert.equal(segments[1]?.binary, "rm");
  });

  it("keeps quoted destructive text as data for echo", () => {
    const segments = parseCommandLine(`echo "rm -rf /"`);
    assert.equal(segments[0]?.binary, "echo");
    assert.ok(segments[0]?.argv.includes("rm -rf /"));
  });

  it("unwraps bash -c", () => {
    const segments = parseCommandLine(`bash -c 'rm -rf /var/www/app'`);
    const flat = flattenSegments(segments);
    assert.ok(flat.some((segment) => segment.binary === "rm"));
  });

  it("unwraps ssh remote commands", () => {
    const segments = parseCommandLine(`ssh prod.example.test 'psql -d app_production -c "DROP TABLE users"'`);
    assert.equal(segments[0]?.binary, "ssh");
    assert.deepEqual(collectRemoteHosts(segments), ["prod.example.test"]);
    const flat = flattenSegments(segments);
    assert.ok(flat.some((segment) => segment.binary === "psql"));
  });

  it("unwraps sudo", () => {
    const segments = parseCommandLine("sudo systemctl restart nginx");
    assert.equal(segments[0]?.binary, "systemctl");
  });

  it("marks unclosed quotes as unparsed", () => {
    const segments = parseCommandLine(`rm -rf "/var/www/app`);
    assert.equal(segments[0]?.unparsed, true);
  });

  it("extracts command substitutions", () => {
    const segments = parseCommandLine("echo $(rm -rf /var/www/app)");
    const flat = flattenSegments(segments);
    assert.ok(flat.some((segment) => segment.binary === "rm"));
  });
});
