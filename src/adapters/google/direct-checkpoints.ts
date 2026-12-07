import { canonicalJson } from "../../core/integrity/canonical-json";
import { type CheckpointCommand, admitCheckpoint, parseCheckpointHistory } from "../../core/portfolio/checkpoints";
import type { IsoDate } from "../../core/values/iso-date";
import type { RestClient } from "./rest";
import { holdsEveryCommand } from "../../core/integrity/known-commands";
import { CHECKPOINT_METADATA_KEY, CHECKPOINT_RECORD_ROLE } from "./sheets-layout";
import { type AppendLog, appendLog, initializeLog, readLog } from "./workbook/append-log";

/**
 * Value-only checkpoints kept in their own hidden tab of the person's spreadsheet.
 * The ledger and the work expenses never read this, and this never reads them.
 * Like the expense log it is append-only, one command per row with a checksum,
 * tagged by developer metadata under its own key, and anchored on the ledger tab
 * so a deleted records tab is reported, never silently replaced by an empty log.
 */

export const CHECKPOINT_LOG_TITLE = "_FolioDash checkpoints";
const LOG: AppendLog = {
  key: CHECKPOINT_METADATA_KEY,
  role: CHECKPOINT_RECORD_ROLE,
  title: CHECKPOINT_LOG_TITLE,
  unreachable: "Your checkpoints could not be checked against Google. Nothing on this device was replaced.",
  unreadable: "Your checkpoints could not be read. Your saved copy was preserved.",
};

export type CheckpointRead =
  | { readonly status: "ok"; readonly commands: readonly CheckpointCommand[] }
  | { readonly status: "absent" }
  | { readonly status: "damaged" | "unavailable"; readonly message: string };

/**
 * What an attempt to add a command came to. Only `saved` means the command is in Google.
 * `no-op`, `refused` and `not-submitted` are known to have appended nothing and carry the
 * latest authoritative log when it could be read. `unknown` may have appended: never retried blindly.
 */
export type CheckpointOutcome =
  | { readonly status: "saved"; readonly commands: readonly CheckpointCommand[] }
  | { readonly status: "no-op"; readonly commands: readonly CheckpointCommand[] }
  | { readonly status: "refused"; readonly message: string; readonly commands?: readonly CheckpointCommand[] }
  /** A command with this id is in Google with different content: an integrity failure, never proof nothing was sent. */
  | { readonly status: "conflict"; readonly message: string; readonly commands: readonly CheckpointCommand[] }
  | { readonly status: "not-submitted"; readonly message: string; readonly commands?: readonly CheckpointCommand[] }
  | { readonly status: "unknown"; readonly message: string };

export type CheckpointPreflight =
  | { readonly status: "admit"; readonly commands: readonly CheckpointCommand[]; readonly absent: boolean }
  | { readonly status: "no-op"; readonly commands: readonly CheckpointCommand[] }
  | { readonly status: "refused"; readonly message: string; readonly commands?: readonly CheckpointCommand[] }
  | { readonly status: "unavailable"; readonly message: string };

/** Every command the device already knows must still be in Google's log, with the same content. */
const MISSING_KNOWN =
  "Google is missing checkpoints already saved on this device. Nothing was sent. Your copy was kept; review the workbook before saving another checkpoint.";

const damaged = (): CheckpointRead => ({
  status: "damaged",
  message:
    "The checkpoint log failed its checks or its records tab is missing. Nothing was reset or recreated. Your device copy was kept.",
});

/**
 * Read-only discovery. The anchor on the ledger tab survives removal of the records tab, so a
 * deleted log is reported as damaged on every device and never initialised again by accident.
 */
export async function readCheckpoints(
  rest: RestClient,
  token: string,
  id: string,
  expectedInitialized = false,
): Promise<CheckpointRead> {
  const read = await readLog(rest, token, id, LOG, expectedInitialized);
  if (read.status === "absent" || read.status === "unavailable") return read;
  const history = read.status === "ok" ? parseCheckpointHistory(read.payloads) : null;
  return history === null ? damaged() : { status: "ok", commands: history.commands };
}

/**
 * Reads the authoritative log and decides, without writing anything, whether a command
 * would change it. A void of something already voided is a no-op and needs no receipt.
 */
export async function preflightCheckpoint(
  rest: RestClient,
  token: string,
  id: string,
  command: CheckpointCommand,
  today: IsoDate,
  expectedInitialized = false,
  known: readonly CheckpointCommand[] = [],
): Promise<CheckpointPreflight> {
  const read = await readCheckpoints(rest, token, id, expectedInitialized);
  if (read.status === "damaged" || read.status === "unavailable")
    return { status: "unavailable", message: read.message };
  const commands = read.status === "ok" ? read.commands : [];
  if (!holdsEveryCommand(commands, known)) return { status: "unavailable", message: MISSING_KNOWN };
  const admission = admitCheckpoint(commands, command, today);
  if (admission.status === "refuse") return { status: "refused", message: admission.message, commands };
  if (admission.status === "no-op") return { status: "no-op", commands };
  return { status: "admit", commands, absent: read.status === "absent" };
}

/** Reads the original command without re-appending. A missing command after a lost answer stays unknown. */
export async function checkCheckpoint(
  rest: RestClient,
  token: string,
  id: string,
  command: CheckpointCommand,
  expectedInitialized = true,
): Promise<CheckpointOutcome> {
  const read = await readCheckpoints(rest, token, id, expectedInitialized);
  if (read.status !== "ok")
    return {
      status: "unknown",
      message: "The save outcome could not be checked yet. Keep this page open and check again before another save.",
    };
  const prior = read.commands.find((entry) => entry.id === command.id);
  if (prior === undefined)
    return {
      status: "unknown",
      message: "That checkpoint is not visible in Google yet. Check again; do not submit it as a new one.",
    };
  if (canonicalJson(prior) !== canonicalJson(command))
    return {
      status: "conflict",
      message:
        "A checkpoint with this save identifier is in Google with different content. The original save cannot be confirmed. Nothing further was written; review the workbook.",
      commands: read.commands,
    };
  return { status: "saved", commands: read.commands };
}

/**
 * Appends one command. The authoritative log is read and the command admitted again here, so a
 * change since the caller's preflight (a competing void, say) becomes a no-op instead of a write.
 */
export async function appendCheckpoint(
  rest: RestClient,
  token: string,
  id: string,
  command: CheckpointCommand,
  today: IsoDate,
  expectedInitialized = false,
  known: readonly CheckpointCommand[] = [],
  alive: () => boolean = () => true,
): Promise<CheckpointOutcome> {
  const cancelled: CheckpointOutcome = {
    status: "not-submitted",
    message: "The account or device state changed, so nothing was sent.",
  };
  let read = await readCheckpoints(rest, token, id, expectedInitialized);
  if (!alive()) return cancelled;
  if (read.status === "absent") {
    if (command.kind === "void")
      return { status: "refused", message: "That checkpoint is not in this log.", commands: [] };
    if (!alive()) return cancelled;
    await initializeLog(rest, token, id, LOG);
    read = await readCheckpoints(rest, token, id);
    // No append has been attempted yet, even if the setup answer was lost.
    if (read.status !== "ok")
      return {
        status: "not-submitted",
        message:
          "Checkpoint setup could not be confirmed. Nothing was submitted; check the Google connection before trying again.",
      };
  }
  if (read.status !== "ok") return { status: "not-submitted", message: read.message };
  // The log read immediately before the append must still hold everything this device knows.
  if (!holdsEveryCommand(read.commands, known)) return { status: "not-submitted", message: MISSING_KNOWN };
  const admission = admitCheckpoint(read.commands, command, today);
  if (admission.status === "refuse") return { status: "refused", message: admission.message, commands: read.commands };
  if (admission.status === "no-op") {
    // An identical id already in the log is a confirmed save; anything else changes nothing.
    return read.commands.some((entry) => entry.id === command.id)
      ? { status: "saved", commands: read.commands }
      : { status: "no-op", commands: read.commands };
  }
  // The last look before the write: if Forget or an account change happened during the reads, nothing is submitted.
  const append = await appendLog(rest, token, id, LOG, [command], alive);
  if (append.status === "cancelled") return cancelled;
  if (append.status === "unavailable")
    return { status: "not-submitted", message: append.message, commands: read.commands };
  if (append.status === "missing-tab")
    return {
      status: "not-submitted",
      message: "The checkpoint tab is missing. Nothing was written.",
      commands: read.commands,
    };
  if (append.status === "not-written")
    return {
      status: "not-submitted",
      message: "Google refused this save. Your draft is intact; reconnect before trying again.",
      commands: read.commands,
    };
  return checkCheckpoint(rest, token, id, command, true);
}
