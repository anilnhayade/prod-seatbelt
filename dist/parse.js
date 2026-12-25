const SSH_VALUE_FLAGS = new Set([
    "-b", "-c", "-D", "-E", "-e", "-F", "-I", "-i", "-J", "-L", "-l", "-m",
    "-O", "-o", "-p", "-Q", "-R", "-S", "-W", "-w",
]);
const WRAPPERS = new Set(["sudo", "doas", "command", "builtin", "nohup", "time", "nice", "ionice", "stdbuf"]);
const SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh"]);
function tokenize(input) {
    const tokens = [];
    let current = "";
    let quoted = false;
    let quote = null;
    let escape = false;
    const push = () => {
        if (current.length > 0 || quoted) {
            tokens.push({ value: current, quoted });
        }
        current = "";
        quoted = false;
    };
    for (let i = 0; i < input.length; i += 1) {
        const ch = input[i];
        if (ch === undefined)
            break;
        if (escape) {
            current += ch;
            escape = false;
            continue;
        }
        if (quote === "'") {
            if (ch === "'") {
                quote = null;
            }
            else {
                current += ch;
            }
            quoted = true;
            continue;
        }
        if (quote === '"') {
            if (ch === "\\") {
                escape = true;
                quoted = true;
                continue;
            }
            if (ch === '"') {
                quote = null;
            }
            else {
                current += ch;
            }
            quoted = true;
            continue;
        }
        if (ch === "\\") {
            escape = true;
            continue;
        }
        if (ch === "'" || ch === '"') {
            quote = ch;
            quoted = true;
            continue;
        }
        if (/\s/.test(ch)) {
            push();
            continue;
        }
        current += ch;
    }
    if (quote) {
        throw new Error("unclosed quote");
    }
    push();
    return tokens;
}
function splitOperators(input) {
    const parts = [];
    let current = "";
    let quote = null;
    let escape = false;
    let depth = 0;
    const flush = () => {
        const trimmed = current.trim();
        if (trimmed)
            parts.push(trimmed);
        current = "";
    };
    for (let i = 0; i < input.length; i += 1) {
        const ch = input[i];
        const next = input[i + 1];
        if (escape) {
            current += ch;
            escape = false;
            continue;
        }
        if (quote === "'") {
            current += ch;
            if (ch === "'")
                quote = null;
            continue;
        }
        if (quote === '"') {
            current += ch;
            if (ch === "\\")
                escape = true;
            else if (ch === '"')
                quote = null;
            continue;
        }
        if (ch === "\\") {
            current += ch;
            escape = true;
            continue;
        }
        if (ch === "'" || ch === '"') {
            quote = ch;
            current += ch;
            continue;
        }
        if (ch === "(")
            depth += 1;
        if (ch === ")" && depth > 0)
            depth -= 1;
        if (depth === 0) {
            if ((ch === "&" && next === "&") || (ch === "|" && next === "|")) {
                flush();
                i += 1;
                continue;
            }
            if (ch === ";" || ch === "\n" || ch === "|") {
                flush();
                continue;
            }
        }
        current += ch;
    }
    if (quote) {
        throw new Error("unclosed quote");
    }
    flush();
    return parts;
}
function extractSubstitutions(input) {
    const found = [];
    const re = /\$\(([^()]*(?:\([^()]*\)[^()]*)*)\)|`([^`]+)`/g;
    let match;
    while ((match = re.exec(input))) {
        found.push((match[1] ?? match[2] ?? "").trim());
    }
    return found.filter(Boolean);
}
function stripEnvAssignments(tokens) {
    let i = 0;
    while (i < tokens.length && tokens[i] && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[i].value) && !tokens[i].quoted) {
        i += 1;
    }
    return tokens.slice(i);
}
function basename(bin) {
    const parts = bin.split(/[\\/]/);
    return parts[parts.length - 1] ?? bin;
}
function parseSsh(tokens, raw) {
    let i = 1;
    let host;
    while (i < tokens.length) {
        const token = tokens[i];
        if (!token)
            break;
        const value = token.value;
        if (value === "--") {
            i += 1;
            break;
        }
        if (value.startsWith("-") && value !== "-") {
            if (SSH_VALUE_FLAGS.has(value) && !value.includes("=") && value.length === 2) {
                i += 2;
                continue;
            }
            i += 1;
            continue;
        }
        host = value.includes("@") ? value.slice(value.lastIndexOf("@") + 1) : value;
        i += 1;
        break;
    }
    const remoteTokens = tokens.slice(i);
    const remote = remoteTokens.map((t) => t.value).join(" ");
    const nested = remote ? parseCommandLine(remote) : [];
    return {
        raw,
        argv: tokens.map((t) => t.value),
        binary: "ssh",
        remoteHost: host,
        nested,
        unparsed: !host,
        unparsedReason: host ? undefined : "ssh command is missing a host",
    };
}
function unwrap(tokens) {
    let current = stripEnvAssignments(tokens);
    while (current.length > 0 && current[0] && WRAPPERS.has(basename(current[0].value))) {
        const wrapper = basename(current[0].value);
        current = current.slice(1);
        if (wrapper === "sudo" || wrapper === "doas") {
            while (current.length > 0 && current[0]?.value.startsWith("-")) {
                const flag = current[0]?.value ?? "";
                current = current.slice(1);
                if (["-u", "-g", "-C", "-h", "-p", "-U", "-r", "-t"].includes(flag) && current.length > 0) {
                    current = current.slice(1);
                }
            }
        }
        else if (wrapper === "nice" || wrapper === "ionice") {
            while (current.length > 0 && current[0]?.value.startsWith("-")) {
                current = current.slice(1);
                if (current.length > 0 && current[0] && /^-?\d+$/.test(current[0].value) === false && current[0].value.startsWith("-")) {
                    continue;
                }
            }
        }
        current = stripEnvAssignments(current);
    }
    return current;
}
function parseSimple(raw) {
    let tokens;
    try {
        tokens = tokenize(raw);
    }
    catch (error) {
        return {
            raw,
            argv: [],
            binary: "",
            nested: [],
            unparsed: true,
            unparsedReason: error instanceof Error ? error.message : "tokenize failed",
        };
    }
    tokens = unwrap(tokens);
    if (tokens.length === 0) {
        return { raw, argv: [], binary: "", nested: [], unparsed: false };
    }
    const binary = basename(tokens[0]?.value ?? "");
    if (binary === "ssh") {
        return parseSsh(tokens, raw);
    }
    if (SHELLS.has(binary)) {
        const cIndex = tokens.findIndex((token, index) => index > 0 && (token.value === "-c" || token.value === "-lc"));
        if (cIndex >= 0 && tokens[cIndex + 1]) {
            const nested = parseCommandLine(tokens[cIndex + 1]?.value ?? "");
            return {
                raw,
                argv: tokens.map((t) => t.value),
                binary,
                nested,
                unparsed: nested.some((segment) => segment.unparsed),
                unparsedReason: nested.find((segment) => segment.unparsed)?.unparsedReason,
            };
        }
    }
    if (binary === "eval" && tokens[1]) {
        const nested = parseCommandLine(tokens.slice(1).map((t) => t.value).join(" "));
        return {
            raw,
            argv: tokens.map((t) => t.value),
            binary,
            nested,
            unparsed: true,
            unparsedReason: "eval cannot be analysed safely",
        };
    }
    const nested = [];
    for (const inner of extractSubstitutions(raw)) {
        nested.push(...parseCommandLine(inner));
    }
    const hasVar = /\$[A-Za-z_{*]/.test(raw) || /\$\d/.test(raw);
    return {
        raw,
        argv: tokens.map((t) => t.value),
        binary,
        nested,
        unparsed: hasVar && nested.length === 0 && /\$[A-Za-z_]/.test(tokens.map((t) => t.value).join(" ")),
        unparsedReason: hasVar ? "command contains unexpanded variables" : undefined,
    };
}
export function parseCommandLine(input) {
    const trimmed = input.trim();
    if (!trimmed)
        return [];
    let parts;
    try {
        parts = splitOperators(trimmed);
    }
    catch (error) {
        return [
            {
                raw: trimmed,
                argv: [],
                binary: "",
                nested: [],
                unparsed: true,
                unparsedReason: error instanceof Error ? error.message : "split failed",
            },
        ];
    }
    const segments = [];
    for (const part of parts) {
        segments.push(parseSimple(part));
    }
    return segments;
}
export function flattenSegments(segments) {
    const out = [];
    const walk = (segment) => {
        out.push(segment);
        for (const child of segment.nested)
            walk(child);
    };
    for (const segment of segments)
        walk(segment);
    return out;
}
export function collectRemoteHosts(segments) {
    const hosts = new Set();
    for (const segment of flattenSegments(segments)) {
        if (segment.remoteHost)
            hosts.add(segment.remoteHost);
    }
    return [...hosts];
}
//# sourceMappingURL=parse.js.map