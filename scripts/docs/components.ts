// Writes the component catalogue into docs/design/components.md. `npm run verify:docs` checks it is current.

import { readFileSync, writeFileSync } from "node:fs";
import { CATALOGUE_DOCUMENT, collectCatalogue, withCatalogue } from "./component-catalogue.ts";
import { trackedFiles } from "../lib/tracked-files.ts";

const files = trackedFiles()
  .filter((path) => path.startsWith("src/"))
  .map((path) => ({ path, text: readFileSync(path, "utf8") }));
const { entries, problems } = collectCatalogue(files);
const document = withCatalogue(readFileSync(CATALOGUE_DOCUMENT, "utf8"), entries);
if (document === null) throw new Error(`${CATALOGUE_DOCUMENT}: the catalogue markers are missing.`);
writeFileSync(CATALOGUE_DOCUMENT, document);
console.log(`Component catalogue written: ${String(entries.length)} entries.`);
if (problems.length > 0) {
  console.error(`Fix these before committing:\n${problems.join("\n")}`);
  process.exitCode = 1;
}
