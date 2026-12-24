// A page cannot import modules, so code that is split into files and runs in one is bundled into a single script, which
// the driver evaluates. The bundle is built fresh on every run, in memory.
import { build } from "esbuild";
import { fileURLToPath } from "node:url";

/** The module at `entry` as a script that leaves its exports in `globalName` on the page's window. */
export async function pageScript(entry: URL, globalName: string): Promise<string> {
  const result = await build({
    entryPoints: [fileURLToPath(entry)],
    bundle: true,
    write: false,
    format: "iife",
    globalName,
    target: "chrome120",
    platform: "browser",
    logLevel: "silent",
  });
  const output = result.outputFiles[0];
  if (output === undefined) throw new Error(`${globalName} did not bundle.`);
  return output.text;
}
