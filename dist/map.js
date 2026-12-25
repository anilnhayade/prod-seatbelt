import { hostname as osHostname } from "node:os";
import { resolve } from "node:path";
import { collectRemoteHosts, flattenSegments } from "./parse.js";
function normalizeHost(host) {
    return host.trim().toLowerCase().replace(/\.$/, "");
}
function pathMatches(candidate, declared) {
    const left = candidate.replace(/\\/g, "/");
    const right = declared.replace(/\\/g, "/").replace(/\/$/, "");
    if (!right)
        return false;
    return left === right || left.startsWith(`${right}/`) || left.includes(right);
}
function extractPaths(command, cwd) {
    const found = new Set();
    const re = /(?:^|[\s='"(:])((?:\/|\.\/|\.\.\/)[^\s'"`;|&<>]+)/g;
    let match;
    while ((match = re.exec(command))) {
        if (match[1])
            found.add(match[1]);
    }
    found.add(cwd);
    return [...found];
}
function extractDbNames(command, segments) {
    const names = new Set();
    const re = /\b(?:-d|--dbname|--database|DATABASE)\s+([A-Za-z0-9_]+)/gi;
    let match;
    while ((match = re.exec(command))) {
        if (match[1])
            names.add(match[1]);
    }
    for (const segment of flattenSegments(segments)) {
        if (["psql", "mysql", "mariadb", "sqlite3"].includes(segment.binary)) {
            for (const arg of segment.argv.slice(1)) {
                if (!arg.startsWith("-") && !arg.includes("=") && !arg.includes("/") && !/\s/.test(arg) && !/^(SELECT|INSERT|UPDATE|DELETE|DROP|SHOW)/i.test(arg)) {
                    names.add(arg);
                }
            }
        }
    }
    const drop = command.match(/\bDROP\s+DATABASE\s+(?:IF\s+EXISTS\s+)?([A-Za-z0-9_]+)/i);
    if (drop?.[1])
        names.add(drop[1]);
    return [...names];
}
function hostMatches(candidate, declared) {
    const host = normalizeHost(candidate);
    return declared.some((item) => {
        const declaredHost = normalizeHost(item);
        return host === declaredHost || host.endsWith(`.${declaredHost}`);
    });
}
export function matchTargets(config, command, cwd, segments, currentHost = osHostname()) {
    const reasons = [];
    const hosts = new Set();
    const paths = new Set();
    const databases = new Set();
    const services = new Set();
    let live = false;
    let copy = false;
    let neverTouch = false;
    let environment;
    const remoteHosts = collectRemoteHosts(segments);
    const commandHosts = [...remoteHosts];
    for (const env of Object.values(config.environments)) {
        for (const host of env.hosts) {
            if (command.toLowerCase().includes(host.toLowerCase())) {
                commandHosts.push(host);
            }
        }
    }
    const mentionedPaths = extractPaths(command, cwd);
    const mentionedDbs = extractDbNames(command, segments);
    const resolvedCwd = resolve(cwd);
    for (const never of config.neverTouch) {
        if (mentionedPaths.some((path) => pathMatches(path, never) || pathMatches(resolve(cwd, path), never)) || command.includes(never)) {
            neverTouch = true;
            reasons.push(`touches never_touch path ${never}`);
        }
    }
    for (const [name, env] of Object.entries(config.environments)) {
        let hit = false;
        if (env.hosts.some((host) => hostMatches(currentHost, [host])) && env.role === "live" && config.protectLocalProdPaths) {
            hit = true;
            hosts.add(currentHost);
            reasons.push(`current host ${currentHost} is in live environment ${name}`);
        }
        for (const host of commandHosts) {
            if (hostMatches(host, env.hosts)) {
                hit = true;
                hosts.add(host);
                reasons.push(`host ${host} belongs to ${name}`);
            }
        }
        for (const declared of env.paths) {
            if (mentionedPaths.some((path) => pathMatches(path, declared) || pathMatches(resolve(cwd, path), declared))) {
                hit = true;
                paths.add(declared);
                reasons.push(`path ${declared} belongs to ${name}`);
            }
            if (pathMatches(resolvedCwd, declared) || pathMatches(cwd, declared)) {
                hit = true;
                paths.add(declared);
                reasons.push(`cwd ${cwd} is inside ${declared}`);
            }
        }
        for (const db of env.databases) {
            if (mentionedDbs.includes(db) || new RegExp(`\\b${db}\\b`).test(command)) {
                hit = true;
                databases.add(db);
                reasons.push(`database ${db} belongs to ${name}`);
            }
        }
        for (const service of env.services) {
            if (new RegExp(`\\b${service}\\b`, "i").test(command)) {
                hit = true;
                services.add(service);
                reasons.push(`service ${service} belongs to ${name}`);
            }
        }
        if (hit) {
            environment = environment ?? name;
            if (env.role === "live")
                live = true;
            if (env.role === "copy")
                copy = true;
        }
    }
    return {
        live,
        copy,
        neverTouch,
        environment,
        reasons: [...new Set(reasons)],
        hosts: [...hosts],
        paths: [...paths],
        databases: [...databases],
        services: [...services],
    };
}
//# sourceMappingURL=map.js.map