// A page cannot import modules, so the converter, which is split into files, is bundled into one script and the driver
// evaluates that. The bundle is built fresh on every run, in memory.
import { build } from "esbuild";
import { fileURLToPath } from "node:url";

/** The converter as a script that leaves `__pageToSvg` on the page's window. */
export async function converterScript(): Promise<string> {
  const result = await build({
    entryPoints: [fileURLToPath(new URL("./export-page.ts", import.meta.url))],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "__pageToSvg",
    target: "chrome120",
    platform: "browser",
    logLevel: "silent",
  });
  const output = result.outputFiles[0];
  if (output === undefined) throw new Error("The converter did not bundle.");
  return output.text;
}
