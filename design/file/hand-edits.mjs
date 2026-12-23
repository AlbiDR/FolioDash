// A build replaces the file. If someone changed it in FigCraft since the last build, that copy is kept in build/edited.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { EDITED, out } from "../paths.mjs";

const mark = out(".built");
const hash = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
export const edited = (file) => existsSync(file) && existsSync(mark) && readFileSync(mark, "utf8") !== hash(file);
export const stamp = (file) => writeFileSync(mark, hash(file));
export function keepHandEdits(file) {
  if (!edited(file)) return;
  const to = `${EDITED}foliodash-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-")}.figcraft`;
  mkdirSync(EDITED, { recursive: true });
  copyFileSync(file, to);
  console.log("the file had been changed since the last build; that copy is", to);
}
