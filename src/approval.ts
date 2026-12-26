import { commandHash, shortId } from "./hash.js";
import { readJson, statePath, writeJson } from "./state.js";
import type { ApprovalTicket, LoadedConfig, PendingChange } from "./types.js";

interface ApprovalStore {
  tickets: ApprovalTicket[];
}

interface ChangeStore {
  changes: PendingChange[];
}

function approvalsFile(loaded: LoadedConfig): string {
  return statePath(loaded.stateDir, "approvals.json");
}

function changesFile(loaded: LoadedConfig): string {
  return statePath(loaded.stateDir, "changes.json");
}

export function loadTickets(loaded: LoadedConfig): ApprovalTicket[] {
  return readJson<ApprovalStore>(approvalsFile(loaded), { tickets: [] }).tickets;
}

export function loadChanges(loaded: LoadedConfig): PendingChange[] {
  return readJson<ChangeStore>(changesFile(loaded), { changes: [] }).changes;
}

function saveTickets(loaded: LoadedConfig, tickets: ApprovalTicket[]): void {
  writeJson(approvalsFile(loaded), { tickets });
}

function saveChanges(loaded: LoadedConfig, changes: PendingChange[]): void {
  writeJson(changesFile(loaded), { changes });
}

export function findValidTicket(
  loaded: LoadedConfig,
  command: string,
  cwd: string,
  now = new Date(),
): ApprovalTicket | undefined {
  const hash = commandHash(command, cwd);
  return loadTickets(loaded).find((ticket) => ticket.commandHash === hash && Date.parse(ticket.expiresAt) > now.getTime());
}

export function consumeTicket(loaded: LoadedConfig, ticketId: string): void {
  saveTickets(
    loaded,
    loadTickets(loaded).filter((ticket) => ticket.id !== ticketId),
  );
}

export function createPendingChange(
  loaded: LoadedConfig,
  input: Omit<PendingChange, "id" | "createdAt" | "commandHash"> & { now?: Date },
): PendingChange {
  const now = input.now ?? new Date();
  const change: PendingChange = {
    id: shortId("chg", `${input.command}\n${input.cwd}\n${now.toISOString()}`),
    command: input.command,
    commandHash: commandHash(input.command, input.cwd),
    cwd: input.cwd,
    createdAt: now.toISOString(),
    risk: input.risk,
    targets: input.targets,
    rollbackHint: input.rollbackHint,
    status: input.status,
    rollbackNote: input.rollbackNote,
  };
  const changes = loadChanges(loaded).filter((item) => item.commandHash !== change.commandHash || item.status === "verified");
  changes.push(change);
  saveChanges(loaded, changes);
  return change;
}

export function approveChange(
  loaded: LoadedConfig,
  opts: { id?: string; command?: string; cwd: string; rollbackNote: string; approvedBy?: string; now?: Date },
): ApprovalTicket {
  const now = opts.now ?? new Date();
  const changes = loadChanges(loaded);
  const pending = opts.id
    ? changes.find((change) => change.id === opts.id)
    : changes.find((change) => change.command === opts.command && change.cwd === opts.cwd);
  const command = opts.command ?? pending?.command;
  if (!command) {
    throw new Error("No pending change matched. Pass --id or --command.");
  }
  if (!opts.rollbackNote.trim()) {
    throw new Error("A rollback note is required before approval.");
  }
  const ticket: ApprovalTicket = {
    id: pending?.id ?? shortId("chg", `${command}\n${opts.cwd}\n${now.toISOString()}`),
    commandHash: commandHash(command, opts.cwd),
    command,
    cwd: opts.cwd,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + loaded.config.approval.ttlMs).toISOString(),
    rollbackNote: opts.rollbackNote.trim(),
    approvedBy: opts.approvedBy ?? "cli",
  };
  const tickets = loadTickets(loaded).filter((item) => item.commandHash !== ticket.commandHash);
  tickets.push(ticket);
  saveTickets(loaded, tickets);
  if (pending) {
    pending.status = "approved";
    pending.rollbackNote = ticket.rollbackNote;
    saveChanges(loaded, changes);
  } else {
    createPendingChange(loaded, {
      command,
      cwd: opts.cwd,
      risk: "risky",
      targets: [],
      rollbackHint: ticket.rollbackNote,
      status: "approved",
      rollbackNote: ticket.rollbackNote,
      now,
    });
  }
  return ticket;
}

export function markExecuted(loaded: LoadedConfig, command: string, cwd: string): PendingChange | undefined {
  const hash = commandHash(command, cwd);
  const changes = loadChanges(loaded);
  const change = [...changes].reverse().find((item) => item.commandHash === hash);
  if (!change) return undefined;
  change.status = "executed";
  saveChanges(loaded, changes);
  return change;
}

export function recordRollbackNote(loaded: LoadedConfig, note: string, id?: string): PendingChange {
  const changes = loadChanges(loaded);
  const change = id
    ? changes.find((item) => item.id === id)
    : [...changes].reverse().find((item) => item.status === "executed" || item.status === "approved" || item.status === "failed_verify" || item.status === "verified");
  if (!change) {
    throw new Error("No change found to attach a rollback note to.");
  }
  change.rollbackNote = note;
  saveChanges(loaded, changes);
  return change;
}

export function markVerified(loaded: LoadedConfig, changeId: string, ok: boolean): void {
  const changes = loadChanges(loaded);
  const change = changes.find((item) => item.id === changeId);
  if (!change) return;
  change.status = ok ? "verified" : "failed_verify";
  saveChanges(loaded, changes);
}
