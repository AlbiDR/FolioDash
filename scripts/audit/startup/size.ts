// Says how large the built app's startup scripts are beside the size a person last accepted. It never fails a build.
//   npm run audit:startup-size        after npm run build
import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import process from "node:process";
import { gzipSync } from "node:zlib";
import { type AcceptedSize, sizeReport, startupScripts } from "./size-policy.ts";

const scripts = startupScripts(readFileSync("dist/web/index.html", "utf8"));
const bytes = scripts
  .map((file) => gzipSync(readFileSync(join("dist/web/assets", basename(file))), { level: 9 }).length)
  .reduce((sum, size) => sum + size, 0);
const accepted = JSON.parse(readFileSync("config/startup-size.json", "utf8")) as AcceptedSize;
const { text, grown } = sizeReport(bytes / 1000, accepted);
console.log(grown && process.env["GITHUB_ACTIONS"] === "true" ? `::warning title=Startup size::${text}` : text);
