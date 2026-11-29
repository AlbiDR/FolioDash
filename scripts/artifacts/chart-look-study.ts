// Builds a local design artifact, outside the production application and public assets.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";
import { STUDY_JS } from "./chart-look-study/interactions.ts";
import { studyHtml } from "./chart-look-study/markup.ts";
import { STUDY_CSS } from "./chart-look-study/styles.ts";

/** One self-contained file: the tokens, the study's styles and its script are inlined, so it opens anywhere. */
export function buildChartLookStudy(): string {
  const output = resolve("dist/chart-look-study");
  mkdirSync(output, { recursive: true });
  const tokens = readFileSync("src/interfaces/web/shared/tokens.css", "utf8");
  writeFileSync(resolve(output, "index.html"), studyHtml(`${tokens}\n${STUDY_CSS}`, STUDY_JS));
  return output;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Study built: ${buildChartLookStudy()}/index.html`);
