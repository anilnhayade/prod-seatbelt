import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readAudit } from "../audit.js";
import { approveChange, loadChanges, recordRollbackNote } from "../approval.js";
import { checkBackup, recordBackup, runBackup } from "../backup.js";
import { loadConfig } from "../config.js";
import { evaluate } from "../decide.js";
import { runHook } from "../hook.js";
import { formatVerify, runVerify } from "../verify.js";
import { runDemo } from "./demo.js";
import { detectAgents } from "./detect.js";
import { runInit } from "./init.js";
function packageVersion() {
    const here = dirname(fileURLToPath(import.meta.url));
    const candidates = [
        resolve(here, "../../package.json"),
        resolve(here, "../../../package.json"),
    ];
    for (const candidate of candidates) {
        try {
            const parsed = JSON.parse(readFileSync(candidate, "utf8"));
            if (parsed.version)
                return parsed.version;
        }
        catch {
            // try the next candidate
        }
    }
    return "0.0.0";
}
function printHelp() {
    process.stdout.write(`prod-seatbelt — safe-change workflow for AI coding agents on live servers

Usage:
  prod-seatbelt init [--claude] [--codex] [--cursor] [--all] [--force]
  prod-seatbelt check --command "<cmd>" [--cwd <dir>]
  prod-seatbelt hook <claude-code|codex|cursor> --phase <pre|post>
  prod-seatbelt backup [--check] [--record <path>]
  prod-seatbelt approve --id <id> --rollback "<note>"
  prod-seatbelt approve --command "<cmd>" --rollback "<note>"
  prod-seatbelt pending
  prod-seatbelt verify
  prod-seatbelt rollback --note "<note>" [--id <id>]
  prod-seatbelt status
  prod-seatbelt log [--limit 50]
  prod-seatbelt demo [--pace]
  prod-seatbelt detect
  prod-seatbelt --version

`);
}
function argValue(args, name) {
    const index = args.indexOf(name);
    if (index >= 0)
        return args[index + 1];
    const prefixed = args.find((arg) => arg.startsWith(`${name}=`));
    return prefixed ? prefixed.slice(name.length + 1) : undefined;
}
function hasFlag(args, name) {
    return args.includes(name);
}
function requireConfig(cwd) {
    const loaded = loadConfig(cwd);
    if (!loaded) {
        throw new Error(`No seatbelt.yml found from ${cwd}. Run prod-seatbelt init.`);
    }
    return loaded;
}
export async function main(argv) {
    const [command, ...args] = argv;
    const cwd = resolve(argValue(args, "--cwd") ?? process.cwd());
    try {
        switch (command) {
            case undefined:
            case "-h":
            case "--help":
            case "help":
                printHelp();
                return 0;
            case "-v":
            case "--version":
            case "version":
                process.stdout.write(`${packageVersion()}\n`);
                return 0;
            case "init": {
                const result = runInit({
                    cwd,
                    claude: hasFlag(args, "--claude"),
                    codex: hasFlag(args, "--codex"),
                    cursor: hasFlag(args, "--cursor"),
                    all: hasFlag(args, "--all"),
                    force: hasFlag(args, "--force"),
                });
                process.stdout.write(`Installed adapters: ${result.agents.join(", ") || "(none)"}\n`);
                for (const path of result.written)
                    process.stdout.write(`  wrote ${path}\n`);
                for (const path of result.skipped)
                    process.stdout.write(`  kept  ${path}\n`);
                process.stdout.write("\nEdit seatbelt.yml with your real hosts, paths, services, and databases.\n");
                process.stdout.write("Codex users: open /hooks and trust the new hook definitions.\n");
                return 0;
            }
            case "detect": {
                const detected = detectAgents(cwd);
                process.stdout.write(`${JSON.stringify(detected, null, 2)}\n`);
                return 0;
            }
            case "check": {
                const cmd = argValue(args, "--command") ?? args.filter((arg) => !arg.startsWith("--")).join(" ");
                if (!cmd)
                    throw new Error("Pass --command");
                const decision = evaluate({ command: cmd, cwd, agent: "cli", consumeApproval: false });
                process.stdout.write(`${JSON.stringify(decision, null, 2)}\n`);
                return decision.action === "deny" ? 2 : 0;
            }
            case "hook": {
                const agent = args[0];
                const phase = (argValue(args, "--phase") ?? "pre");
                if (!agent)
                    throw new Error("Pass an agent: claude-code, codex, or cursor");
                const result = await runHook(agent, phase);
                if (result.stdout)
                    process.stdout.write(result.stdout.endsWith("\n") ? result.stdout : `${result.stdout}\n`);
                if (result.stderr)
                    process.stderr.write(result.stderr.endsWith("\n") ? result.stderr : `${result.stderr}\n`);
                return result.exitCode;
            }
            case "backup": {
                const loaded = requireConfig(cwd);
                if (hasFlag(args, "--check")) {
                    const status = checkBackup(loaded);
                    process.stdout.write(`${status.ok ? "OK" : "MISSING"}  ${status.reason}\n`);
                    return status.ok ? 0 : 2;
                }
                const record = argValue(args, "--record");
                const marker = record ? recordBackup(loaded, record, "record") : runBackup(loaded);
                process.stdout.write(`Recorded backup ${marker.path}\n`);
                return 0;
            }
            case "approve": {
                const loaded = requireConfig(cwd);
                const rollback = argValue(args, "--rollback") ?? argValue(args, "--note");
                if (!rollback)
                    throw new Error("Approval requires --rollback \"how to undo this change\"");
                const ticket = approveChange(loaded, {
                    id: argValue(args, "--id"),
                    command: argValue(args, "--command"),
                    cwd,
                    rollbackNote: rollback,
                });
                process.stdout.write(`Approved ${ticket.id} until ${ticket.expiresAt}\n`);
                process.stdout.write(`Rollback: ${ticket.rollbackNote}\n`);
                return 0;
            }
            case "pending": {
                const loaded = requireConfig(cwd);
                const changes = loadChanges(loaded).filter((change) => change.status === "pending_approval" || change.status === "approved");
                process.stdout.write(`${JSON.stringify(changes, null, 2)}\n`);
                return 0;
            }
            case "verify": {
                const loaded = requireConfig(cwd);
                const results = runVerify(loaded);
                process.stdout.write(`${formatVerify(results)}\n`);
                return results.every((result) => result.ok) ? 0 : 2;
            }
            case "rollback": {
                const loaded = requireConfig(cwd);
                const note = argValue(args, "--note");
                if (!note)
                    throw new Error("Pass --note");
                const change = recordRollbackNote(loaded, note, argValue(args, "--id"));
                process.stdout.write(`Recorded rollback note for ${change.id}\n`);
                return 0;
            }
            case "status": {
                const loaded = requireConfig(cwd);
                const backup = checkBackup(loaded);
                process.stdout.write(`config: ${loaded.configPath}\n`);
                process.stdout.write(`backup: ${backup.ok ? "ok" : "missing"} — ${backup.reason}\n`);
                process.stdout.write(`environments: ${Object.keys(loaded.config.environments).join(", ") || "(none)"}\n`);
                process.stdout.write(`verify checks: ${loaded.config.verify.checks.length}\n`);
                return 0;
            }
            case "log": {
                const loaded = requireConfig(cwd);
                const limit = Number(argValue(args, "--limit") ?? "50");
                for (const event of readAudit(loaded, limit)) {
                    process.stdout.write(`${event.ts} ${event.action.padEnd(6)} ${event.ruleId} ${event.command}\n`);
                }
                return 0;
            }
            case "demo":
                return runDemo({ paceMs: hasFlag(args, "--pace") ? 700 : 0 });
            default:
                printHelp();
                return 1;
        }
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        process.stderr.write(`prod-seatbelt: ${message}\n`);
        return 1;
    }
}
const invokedDirectly = process.argv[1] && /(?:cli\/main\.(?:ts|js)|cli\/bundle\.js|prod-seatbelt(?:\.js)?)$/.test(process.argv[1]);
if (invokedDirectly) {
    const code = await main(process.argv.slice(2));
    process.exit(code);
}
//# sourceMappingURL=main.js.map