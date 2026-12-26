import { spawnSync } from "node:child_process";
export function runVerify(loaded) {
    return loaded.config.verify.checks.map((check) => {
        const result = spawnSync(check.command, {
            shell: true,
            cwd: loaded.rootDir,
            encoding: "utf8",
            timeout: check.timeoutMs,
        });
        const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
        const timedOut = result.error && "code" in result.error && result.error.code === "ETIMEDOUT";
        let ok = result.status === 0 && !timedOut;
        if (ok && check.expect !== undefined) {
            ok = output.includes(check.expect);
        }
        return {
            name: check.name,
            ok,
            output: timedOut ? `timed out after ${check.timeoutMs}ms` : output,
            expect: check.expect,
        };
    });
}
export function formatVerify(results) {
    if (results.length === 0) {
        return "No verify.checks configured. Add health checks to seatbelt.yml.";
    }
    return results
        .map((result) => `${result.ok ? "PASS" : "FAIL"}  ${result.name}${result.output ? ` — ${result.output.slice(0, 200)}` : ""}`)
        .join("\n");
}
//# sourceMappingURL=verify.js.map