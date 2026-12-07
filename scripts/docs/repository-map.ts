// Writes docs/architecture/repository-map.md. `npm run verify:docs` checks the file is current.

import { readFileSync, writeFileSync } from "node:fs";
import { renderMap } from "./repository-map-render.ts";
import { trackedFiles } from "../lib/tracked-files.ts";

const files = trackedFiles();
writeFileSync(
  "docs/architecture/repository-map.md",
  renderMap(files, (file) => readFileSync(file, "utf8")),
);
console.log("Repository map written.");
