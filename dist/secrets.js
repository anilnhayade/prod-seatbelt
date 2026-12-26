const PATTERNS = [
    { re: /\b(postgres(?:ql)?:\/\/[^:\s/]+):([^@\s/]+)@/gi, replace: "$1:********@" },
    { re: /\b(mysql:\/\/[^:\s/]+):([^@\s/]+)@/gi, replace: "$1:********@" },
    { re: /\b(mongodb(?:\+srv)?:\/\/[^:\s/]+):([^@\s/]+)@/gi, replace: "$1:********@" },
    { re: /\b(redis:\/\/[^:\s/]*):([^@\s/]+)@/gi, replace: "$1:********@" },
    {
        re: /\b((?:password|passwd|pwd|pass|secret|token|api[_-]?key|access[_-]?key|auth)\s*[=:]\s*)([^\s'"]+)/gi,
        replace: "$1********",
    },
    { re: /(--(?:password|pass|token|secret|api-key)\s+)(\S+)/gi, replace: "$1********" },
    { re: /\b(PGPASSWORD|MYSQL_PWD|AWS_SECRET_ACCESS_KEY|AWS_SESSION_TOKEN)=([^\s]+)/g, replace: "$1=********" },
    { re: /\b(AKIA[0-9A-Z]{16})\b/g, replace: "AKIA****************" },
    { re: /\b(ghp_[A-Za-z0-9]{20,})\b/g, replace: "ghp_********" },
    { re: /\b(github_pat_[A-Za-z0-9_]{20,})\b/g, replace: "github_pat_********" },
    { re: /\b(sk-[A-Za-z0-9_-]{16,})\b/g, replace: "sk-********" },
    { re: /\b(xox[baprs]-[A-Za-z0-9-]{10,})\b/g, replace: "xox*-********" },
    { re: /(Bearer\s+)[A-Za-z0-9._\-+=/]{8,}/gi, replace: "$1********" },
    { re: /(-p)([^\s-][^\s]*)/g, replace: "$1********" },
];
export function maskSecrets(input) {
    let out = input;
    for (const { re, replace } of PATTERNS) {
        out = out.replace(re, replace);
    }
    return out;
}
export function looksLikeSecretDump(command) {
    const c = command.toLowerCase();
    if (/\b(cat|less|more|head|tail|bat|nl)\b/.test(c) && /(\.env\b|id_rsa|id_ed25519|\.pem\b|credentials|secrets?\b)/.test(c)) {
        return true;
    }
    if (/\b(printenv|env)\b/.test(c) && !/\b(grep|awk|sed)\b/.test(c)) {
        return true;
    }
    if (/\b(echo|printf)\b/.test(c) && /\$(?:password|passwd|secret|token|api_key)/i.test(command)) {
        return true;
    }
    return false;
}
//# sourceMappingURL=secrets.js.map