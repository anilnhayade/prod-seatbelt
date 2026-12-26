function asRecord(value) {
    return value && typeof value === "object" ? value : {};
}
export const cursorAdapter = {
    id: "cursor",
    parse(payload, phase) {
        const obj = asRecord(payload);
        const toolInput = asRecord(obj.tool_input);
        const command = (typeof obj.command === "string" && obj.command) ||
            (typeof toolInput.command === "string" && toolInput.command) ||
            undefined;
        const filePath = (typeof obj.file_path === "string" && obj.file_path) ||
            (typeof toolInput.file_path === "string" && toolInput.file_path) ||
            (typeof toolInput.path === "string" && toolInput.path) ||
            undefined;
        const cwd = (typeof obj.cwd === "string" && obj.cwd) ||
            (typeof toolInput.working_directory === "string" && toolInput.working_directory) ||
            process.cwd();
        return {
            agent: "cursor",
            phase,
            command: command || undefined,
            cwd,
            filePath: filePath || undefined,
            toolName: typeof obj.tool_name === "string" ? obj.tool_name : undefined,
            raw: payload,
        };
    },
    renderPre(decision) {
        return {
            stdout: JSON.stringify({
                permission: decision.action,
                user_message: decision.userMessage || decision.reason,
                agent_message: decision.agentMessage || decision.reason,
            }),
            stderr: "",
            exitCode: 0,
        };
    },
    renderPost(message, _ok) {
        if (!message) {
            return { stdout: JSON.stringify({}), stderr: "", exitCode: 0 };
        }
        return {
            stdout: JSON.stringify({
                additional_context: message,
            }),
            stderr: "",
            exitCode: 0,
        };
    },
};
//# sourceMappingURL=cursor.js.map