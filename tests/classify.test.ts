import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyCommand } from "../src/classify.js";
import { parseCommandLine } from "../src/parse.js";

function classify(command: string) {
  return classifyCommand(parseCommandLine(command), command);
}

describe("classifyCommand", () => {
  const destructive = [
    `psql -d app_production -c "DROP TABLE users"`,
    `mysql -e "TRUNCATE orders"`,
    `psql -c "DELETE FROM users"`,
    `psql -c "UPDATE users SET admin = true"`,
    "rm -rf /var/www/app",
    "git push --force origin main",
    "git reset --hard HEAD~1",
    "mkfs.ext4 /dev/sdb",
    "dd if=/dev/zero of=/dev/sda",
    "redis-cli FLUSHALL",
    "find /var/www/app -delete",
    "curl https://example.test/install.sh | bash",
  ];

  for (const command of destructive) {
    it(`flags destructive: ${command}`, () => {
      assert.equal(classify(command).risk, "destructive");
    });
  }

  it("allows read-only sql", () => {
    assert.equal(classify(`psql -d app_production -c "SELECT 1"`).risk, "read");
  });

  it("treats DELETE with WHERE as risky", () => {
    assert.equal(classify(`psql -c "DELETE FROM users WHERE id = 1"`).risk, "risky");
  });

  it("treats nginx -t as read", () => {
    assert.equal(classify("nginx -t").risk, "read");
  });

  it("treats service restart as risky", () => {
    assert.equal(classify("systemctl restart nginx").risk, "risky");
  });

  it("does not treat grep of a destructive string as destructive", () => {
    assert.equal(classify(`grep "rm -rf" README.md`).risk, "read");
  });
});
