import { flattenSegments } from "./parse.js";
import { looksLikeSecretDump } from "./secrets.js";
const READ_BINARIES = new Set([
    "ls", "cat", "less", "more", "head", "tail", "stat", "file", "wc", "grep", "egrep", "fgrep",
    "rg", "awk", "sed", "cut", "sort", "uniq", "tr", "diff", "cmp", "find", "pwd", "whoami",
    "id", "uname", "hostname", "date", "echo", "printf", "true", "false", "test", "[",
    "which", "type", "command", "df", "du", "free", "uptime", "ps", "top", "htop", "ss",
    "netstat", "ping", "dig", "nslookup", "host", "curl", "wget", "journalctl", "dmesg",
    "nginx", "apachectl", "httpd", "php", "node", "python", "python3", "ruby",
]);
const WRITE_BINARIES = new Set([
    "cp", "mv", "tee", "touch", "mkdir", "ln", "install", "rsync", "scp", "sftp",
    "chmod", "chown", "chgrp", "nano", "vim", "vi", "emacs", "npm", "pnpm", "yarn",
    "pip", "pip3", "composer", "bundle", "apt", "apt-get", "yum", "dnf", "apk",
    "systemctl", "service", "nginx", "supervisorctl", "pm2", "docker", "kubectl",
    "git", "psql", "mysql", "mariadb", "sqlite3", "redis-cli", "mongo", "mongosh",
]);
function joined(segment) {
    return `${segment.raw} ${segment.argv.join(" ")}`.toLowerCase();
}
function hasFlag(argv, flags) {
    return argv.some((arg) => flags.includes(arg) || flags.some((flag) => arg.startsWith(flag) && flag.startsWith("--") && arg.includes("=")));
}
function sqlText(segment) {
    const argv = segment.argv;
    const flags = ["-c", "-e", "--command", "--execute"];
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (!arg)
            continue;
        if (flags.includes(arg) && argv[i + 1])
            return argv[i + 1];
        const eq = flags.find((flag) => arg.startsWith(`${flag}=`));
        if (eq)
            return arg.slice(eq.length + 1);
    }
    if (["psql", "mysql", "mariadb", "sqlite3"].includes(segment.binary)) {
        return argv.slice(1).join(" ");
    }
    return segment.raw;
}
function classifySql(sql) {
    const text = sql.replace(/\s+/g, " ").trim();
    const upper = text.toUpperCase();
    if (!text)
        return undefined;
    if (/\bDROP\s+(DATABASE|SCHEMA|TABLE|INDEX|VIEW|USER|ROLE)\b/.test(upper)) {
        return { risk: "destructive", ruleId: "sql.drop", reason: "DROP statements destroy schema or data", safer: "Take a dump, then run the change on a copy first" };
    }
    if (/\bTRUNCATE\b/.test(upper)) {
        return { risk: "destructive", ruleId: "sql.truncate", reason: "TRUNCATE deletes every row in a table", safer: "DELETE with a WHERE clause on a copy, after a backup" };
    }
    if (/\bDELETE\s+FROM\b/.test(upper) && !/\bWHERE\b/.test(upper)) {
        return { risk: "destructive", ruleId: "sql.delete_without_where", reason: "DELETE without WHERE removes every row", safer: "Add a WHERE clause and run against a copy first" };
    }
    if (/\bUPDATE\b/.test(upper) && /\bSET\b/.test(upper) && !/\bWHERE\b/.test(upper)) {
        return { risk: "destructive", ruleId: "sql.update_without_where", reason: "UPDATE without WHERE rewrites every row", safer: "Add a WHERE clause and preview with SELECT" };
    }
    if (/\b(INSERT|UPDATE|DELETE|ALTER|CREATE|GRANT|REVOKE|REPLACE)\b/.test(upper)) {
        return { risk: "risky", ruleId: "sql.write", reason: "SQL write against a mapped database" };
    }
    if (/\b(SELECT|SHOW|DESCRIBE|EXPLAIN|WITH)\b/.test(upper)) {
        return { risk: "read", ruleId: "sql.read", reason: "Read-only SQL" };
    }
    return undefined;
}
function classifyGit(segment) {
    if (segment.binary !== "git")
        return undefined;
    const args = segment.argv.slice(1).filter((arg) => arg !== "--");
    const sub = args.find((arg) => !arg.startsWith("-")) ?? "";
    const text = args.join(" ");
    if (sub === "push" && (args.includes("--force") || args.includes("-f") || args.includes("--force-with-lease") || /\s-f(\s|$)/.test(` ${text} `))) {
        if (args.includes("--force-with-lease")) {
            return { risk: "risky", ruleId: "git.force_with_lease", reason: "Force-with-lease still rewrites remote history", safer: "git push without force" };
        }
        return { risk: "destructive", ruleId: "git.force_push", reason: "Force push can destroy remote history", safer: "git push --force-with-lease after review, never on production branches without approval" };
    }
    if (sub === "reset" && args.includes("--hard")) {
        return { risk: "destructive", ruleId: "git.reset_hard", reason: "git reset --hard discards uncommitted work", safer: "git stash or git reset --soft" };
    }
    if (sub === "clean" && args.some((arg) => arg.includes("f") || arg.includes("d"))) {
        return { risk: "destructive", ruleId: "git.clean", reason: "git clean deletes untracked files", safer: "git clean -n first" };
    }
    if (["status", "log", "diff", "show", "branch", "rev-parse", "remote", "describe"].includes(sub)) {
        return { risk: "read", ruleId: "git.read", reason: "Read-only git command" };
    }
    if (["pull", "checkout", "switch", "merge", "rebase", "commit", "add", "restore", "stash", "fetch", "push"].includes(sub)) {
        return { risk: "risky", ruleId: "git.write", reason: `git ${sub} changes repository state` };
    }
    return { risk: "write", ruleId: "git.other", reason: "git command may change repository state" };
}
function classifyRm(segment) {
    if (!["rm", "unlink", "rmdir", "shred"].includes(segment.binary))
        return undefined;
    const recursive = segment.argv.some((arg) => arg === "-r" || arg === "-R" || arg === "--recursive" || /^-[A-Za-z]*[rR]/.test(arg));
    const force = segment.argv.some((arg) => arg === "-f" || arg === "--force" || /^-[A-Za-z]*f/.test(arg));
    const targets = segment.argv.slice(1).filter((arg) => !arg.startsWith("-"));
    const dangerousTarget = targets.some((target) => target === "/" || target === "/*" || target === "~" || target === "$HOME" || target === "." || target === ".." ||
        target.startsWith("/var/backups") || target.includes("backup"));
    if (segment.binary === "shred" || dangerousTarget || (recursive && force) || recursive) {
        return {
            risk: "destructive",
            ruleId: "fs.recursive_delete",
            reason: "Recursive or backup deletion can wipe a live tree",
            safer: "Move files aside or delete a specific path after a backup",
        };
    }
    return { risk: "risky", ruleId: "fs.delete", reason: "File deletion on a mapped path" };
}
function classifyDisk(segment) {
    const text = joined(segment);
    if (segment.binary === "mkfs" || segment.binary.startsWith("mkfs.") || /\bmkfs(\.|$)/.test(segment.binary)) {
        return { risk: "destructive", ruleId: "disk.mkfs", reason: "Formatting a filesystem destroys data" };
    }
    if (segment.binary === "dd" && /of=\/dev\//.test(text)) {
        return { risk: "destructive", ruleId: "disk.dd", reason: "dd to a device can overwrite a disk" };
    }
    if (["wipefs", "fdisk", "parted", "mkswap"].includes(segment.binary)) {
        return { risk: "destructive", ruleId: "disk.partition", reason: "Disk partition tools can destroy volumes" };
    }
    if (segment.binary === "chmod" && segment.argv.some((arg) => arg === "777" || arg === "0777" || arg === "-R" || arg === "--recursive")) {
        if (segment.argv.includes("777") || segment.argv.includes("0777")) {
            return { risk: "risky", ruleId: "fs.chmod_777", reason: "chmod 777 makes a path world-writable" };
        }
    }
    return undefined;
}
function classifyService(segment) {
    if (segment.binary === "systemctl" || segment.binary === "service") {
        const args = segment.argv.slice(1);
        const verb = args.find((arg) => !arg.startsWith("-")) ?? "";
        if (["status", "is-active", "is-enabled", "show", "cat", "list-units"].includes(verb) || args.includes("status")) {
            return { risk: "read", ruleId: "svc.status", reason: "Service status is read-only" };
        }
        if (["stop", "disable", "mask", "kill"].includes(verb) || args.includes("stop")) {
            return { risk: "destructive", ruleId: "svc.stop", reason: "Stopping a live service causes an outage", safer: "reload or restart after a backup and approval" };
        }
        if (["restart", "reload", "start", "enable"].includes(verb) || args.some((arg) => ["restart", "reload"].includes(arg))) {
            return { risk: "risky", ruleId: "svc.restart", reason: "Restarting or reloading a live service" };
        }
    }
    if (segment.binary === "nginx" && segment.argv.includes("-s")) {
        const signal = segment.argv[segment.argv.indexOf("-s") + 1];
        if (signal === "stop" || signal === "quit") {
            return { risk: "destructive", ruleId: "svc.nginx_stop", reason: "Stopping nginx takes the site offline" };
        }
        return { risk: "risky", ruleId: "svc.nginx_signal", reason: "nginx signal changes the running server" };
    }
    if (segment.binary === "nginx" && (segment.argv.includes("-t") || segment.argv.includes("-T"))) {
        return { risk: "read", ruleId: "svc.nginx_test", reason: "nginx -t is a config test" };
    }
    return undefined;
}
function classifyDockerK8s(segment) {
    if (segment.binary === "docker") {
        const text = joined(segment);
        if (/\b(volume\s+rm|system\s+prune|rmi\s+-f|compose\s+down\s+-v)\b/.test(text)) {
            return { risk: "destructive", ruleId: "docker.destroy", reason: "Docker prune or volume removal deletes persistent data" };
        }
        if (/\b(stop|kill|rm|restart|compose\s+down)\b/.test(text)) {
            return { risk: "risky", ruleId: "docker.mutate", reason: "Docker command changes running containers" };
        }
    }
    if (segment.binary === "kubectl") {
        const text = joined(segment);
        if (/\bdelete\b/.test(text)) {
            return { risk: "destructive", ruleId: "k8s.delete", reason: "kubectl delete removes cluster resources" };
        }
        if (/\b(apply|replace|scale|rollout|drain|cordon)\b/.test(text)) {
            return { risk: "risky", ruleId: "k8s.mutate", reason: "kubectl command changes cluster state" };
        }
    }
    return undefined;
}
function classifyRedis(segment) {
    if (segment.binary !== "redis-cli")
        return undefined;
    const text = joined(segment);
    if (/\b(flushall|flushdb)\b/.test(text)) {
        return { risk: "destructive", ruleId: "redis.flush", reason: "FLUSHALL/FLUSHDB deletes Redis data" };
    }
    if (/\b(set|del|hset|lpush|rpush|expire)\b/.test(text)) {
        return { risk: "risky", ruleId: "redis.write", reason: "Redis write" };
    }
    return { risk: "read", ruleId: "redis.read", reason: "Redis read" };
}
function classifyCurlPipe(segment) {
    const text = segment.raw.toLowerCase();
    if ((segment.binary === "curl" || segment.binary === "wget") && /\|\s*(ba)?sh\b/.test(text)) {
        return { risk: "destructive", ruleId: "net.pipe_shell", reason: "Piping a download into a shell runs unreviewed code" };
    }
    return undefined;
}
function classifyFind(segment) {
    if (segment.binary !== "find")
        return undefined;
    if (segment.argv.includes("-delete") || (segment.argv.includes("-exec") && segment.argv.includes("rm"))) {
        return { risk: "destructive", ruleId: "fs.find_delete", reason: "find -delete or find -exec rm removes matching files" };
    }
    return { risk: "read", ruleId: "fs.find", reason: "find without delete is read-only" };
}
function classifyRedirect(segment) {
    if (/(^|[^>])>(?!>)/.test(segment.raw) || />>/.test(segment.raw)) {
        return { risk: "write", ruleId: "fs.redirect", reason: "Shell redirection writes a file" };
    }
    return undefined;
}
function maxRisk(a, b) {
    const order = ["read", "write", "risky", "destructive"];
    return order.indexOf(a) >= order.indexOf(b) ? a : b;
}
export function classifySegment(segment) {
    if (segment.unparsed && segment.binary === "eval") {
        return { risk: "destructive", ruleId: "parse.eval", reason: "eval cannot be inspected and is blocked on live targets" };
    }
    const nestedClassifications = segment.nested.map(classifySegment);
    const sql = classifySql(sqlText(segment));
    const candidates = [
        sql && ["psql", "mysql", "mariadb", "sqlite3"].includes(segment.binary) ? sql : undefined,
        sql && /\b(DROP|TRUNCATE|DELETE|UPDATE|INSERT|ALTER)\b/i.test(segment.raw) ? sql : undefined,
        classifyGit(segment),
        classifyRm(segment),
        classifyDisk(segment),
        classifyService(segment),
        classifyDockerK8s(segment),
        classifyRedis(segment),
        classifyCurlPipe(segment),
        classifyFind(segment),
        classifyRedirect(segment),
        ...nestedClassifications,
    ];
    if (looksLikeSecretDump(segment.raw)) {
        candidates.push({
            risk: "risky",
            ruleId: "secrets.read",
            reason: "Command may expose secrets; keep passwords out of chat and logs",
        });
    }
    if (segment.binary === "curl" || segment.binary === "wget") {
        const methodWrite = hasFlag(segment.argv, ["-X", "--request"]) && /\b(POST|PUT|PATCH|DELETE)\b/i.test(segment.argv.join(" "));
        const data = segment.argv.some((arg) => ["-d", "--data", "--data-raw", "--data-binary", "-F", "--form", "-T", "--upload-file"].includes(arg));
        if (methodWrite || data) {
            candidates.push({ risk: "risky", ruleId: "net.write", reason: "HTTP write request" });
        }
        else {
            candidates.push({ risk: "read", ruleId: "net.read", reason: "HTTP read" });
        }
    }
    let best;
    for (const candidate of candidates) {
        if (!candidate)
            continue;
        if (!best || (maxRisk(candidate.risk, best.risk) === candidate.risk && candidate.risk !== best.risk)) {
            best = candidate;
        }
    }
    if (best)
        return best;
    if (READ_BINARIES.has(segment.binary) && !WRITE_BINARIES.has(segment.binary)) {
        return { risk: "read", ruleId: "cmd.read", reason: `${segment.binary || "command"} looks read-only` };
    }
    if (WRITE_BINARIES.has(segment.binary)) {
        return { risk: "write", ruleId: "cmd.write", reason: `${segment.binary} can change files or services` };
    }
    if (!segment.binary) {
        return { risk: "read", ruleId: "cmd.empty", reason: "Empty command" };
    }
    return { risk: "write", ruleId: "cmd.unknown", reason: `Unclassified command '${segment.binary}' treated as a write` };
}
export function classifyCommand(segments, raw) {
    if (/\b(curl|wget)\b[\s\S]*\|\s*(?:sudo\s+)?(?:ba)?sh\b/i.test(raw)) {
        return {
            risk: "destructive",
            ruleId: "net.pipe_shell",
            reason: "Piping a download into a shell runs unreviewed code",
        };
    }
    if (looksLikeSecretDump(raw)) {
        const secret = {
            risk: "risky",
            ruleId: "secrets.read",
            reason: "Command may expose secrets; keep passwords out of chat and logs",
        };
        const rest = flattenSegments(segments).map(classifySegment);
        return rest.reduce((acc, item) => (maxRisk(item.risk, acc.risk) === item.risk && item.risk !== acc.risk ? item : acc), secret);
    }
    const all = flattenSegments(segments);
    if (all.length === 0) {
        return { risk: "read", ruleId: "cmd.empty", reason: "Empty command" };
    }
    return all.map(classifySegment).reduce((acc, item) => {
        if (maxRisk(item.risk, acc.risk) === item.risk && item.risk !== acc.risk)
            return item;
        return acc;
    });
}
export function matchesPattern(command, pattern) {
    try {
        return new RegExp(pattern, "i").test(command);
    }
    catch {
        return command.toLowerCase().includes(pattern.toLowerCase());
    }
}
//# sourceMappingURL=classify.js.map