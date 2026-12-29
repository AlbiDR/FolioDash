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

/**
 * `text` as a string literal to write into code that the page evaluates. JSON.stringify alone leaves "<", ">" and the
 * two Unicode line separators as they are, which is not safe in every place code can end up, so they are escaped too.
 */
export function scriptLiteral(text: string): string {
  return JSON.stringify(text).replace(
    /[<>\u2028\u2029]/g,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}
