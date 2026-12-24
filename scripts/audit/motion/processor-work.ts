// How much work a set of processes has done, counted in processor instructions. Processor time says little here: the
// same drawing takes up to four times as long on a Mac that has lowered its clock or moved the browser to its slower
// cores. The number of instructions stays the same. macOS counts them for every process, and its own scripting tool can
// read the counter, so this needs nothing installed.
import { execFileSync } from "node:child_process";

/** Where `struct rusage_info_v4` (sys/resource.h) holds ri_instructions, and the number that asks for that struct. */
const INSTRUCTIONS_AT = 248;
const USAGE_VERSION = 4;
const USAGE_SIZE = 512;
const READ_USAGE = `function run(ids) {
  ObjC.import("Foundation");
  ObjC.bindFunction("proc_pid_rusage", ["int", ["int", "int", "void *"]]);
  return ids.map((id) => {
    const usage = $.NSMutableData.dataWithLength(${String(USAGE_SIZE)});
    const failed = $.proc_pid_rusage(Number(id), ${String(USAGE_VERSION)}, usage.mutableBytes) !== 0;
    return failed ? "" : ObjC.unwrap(usage.base64EncodedStringWithOptions(0));
  }).join("\\n");
}`;

/** Millions of instructions the processes have run since they started, all together. */
export function processorWork(ids: readonly number[]): number {
  if (ids.length === 0) throw new Error("There is no browser process to measure.");
  const usages = execFileSync("osascript", ["-l", "JavaScript", "-e", READ_USAGE, ...ids.map(String)], {
    encoding: "utf8",
  });
  let instructions = 0;
  for (const usage of usages.replace(/\n$/, "").split("\n")) {
    if (usage === "") throw new Error("A browser process ended during the measurement. Run it again.");
    instructions += Number(Buffer.from(usage, "base64").readBigUInt64LE(INSTRUCTIONS_AT));
  }
  if (instructions === 0) throw new Error("This Mac does not count the instructions of a process.");
  return instructions / 1e6;
}
