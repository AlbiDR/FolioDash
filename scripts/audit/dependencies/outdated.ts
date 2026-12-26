// The weekly dependency update (docs/operations/dependencies.md, "Keeping current"). It finds every newer version of
// the npm packages, the pinned GitHub Actions and the Node LTS, applies what stays on the same major line, and records
// each new major in config/pending-majors.json, dated, until a person moves to it. A major is never applied here.
//   npm run audit:outdated                      report only, changes nothing
//   node scripts/audit/dependencies/outdated.ts --apply      also edit package.json, the lockfile, the workflows and the record
//   --hold-workflows                            leave everything that needs a workflow file changed, and say so: the
//                                               weekly job's token may not push one
//   --report <file>                             also write the report as markdown

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import process from "node:process";
import {
  choose,
  pinnedActions,
  parsePending,
  renderPending,
  renderReport,
  repinAction,
  splitSpec,
  updatePending,
  type Applied,
  type Seen,
} from "./outdated-policy.ts";

const apply = process.argv.includes("--apply");
const holdWorkflows = process.argv.includes("--hold-workflows");
const reportFlag = process.argv.indexOf("--report");
const reportFile = reportFlag === -1 ? null : (process.argv[reportFlag + 1] ?? null);
const today = new Date().toISOString().slice(0, 10);
const PENDING_FILE = "config/pending-majors.json";
const SETUP_ACTION = ".github/actions/setup-project/action.yml";

const tool = (command: string, args: string[]): string =>
  execFileSync(command, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();

const applied: Applied[] = [];
const seen: Seen[] = [];
const notes: string[] = [];
/** Newer releases this run leaves alone because they change a workflow file. */
const held: string[] = [];

// npm packages: package.json declares them; the registry knows every release.
let manifestText = readFileSync("package.json", "utf8");
const manifest = JSON.parse(manifestText) as {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};
const declared = { ...manifest.dependencies, ...manifest.devDependencies };
for (const [name, spec] of Object.entries(declared)) {
  const parts = splitSpec(spec);
  if (parts === null) continue;
  try {
    const published = JSON.parse(tool("npm", ["view", name, "versions", "--json"])) as string[] | string;
    const choice = choose(parts.version, typeof published === "string" ? [published] : published);
    // The Playwright package and the image in the workflow must be the same release, so they are held together.
    if (choice.apply !== null && holdWorkflows && name === "playwright")
      held.push(`${name} ${parts.version} to ${choice.apply}`);
    else if (choice.apply !== null) {
      applied.push({ name, from: parts.version, to: choice.apply });
      const escaped = name.replaceAll(/[.*+?^${}()|[\]\\/]/g, "\\$&");
      manifestText = manifestText.replace(
        new RegExp(`("${escaped}":\\s*")[^"]+(")`),
        `$1${parts.prefix}${choice.apply}$2`,
      );
    }
    if (choice.major !== null) seen.push({ name, kind: "npm", current: parts.version, latest: choice.major });
  } catch {
    notes.push(`${name}: the registry did not answer`);
  }
}

// GitHub Actions: pinned by commit, with the release in the comment.
const workflowFiles = [
  ...readdirSync(".github/workflows").map((file) => `.github/workflows/${file}`),
  ...readdirSync(".github/actions").map((folder) => `.github/actions/${folder}/action.yml`),
].filter((file) => existsSync(file));
const texts = new Map(workflowFiles.map((file) => [file, readFileSync(file, "utf8")]));
const pins = new Map<string, ReturnType<typeof pinnedActions>[number]>();
for (const text of texts.values()) for (const pin of pinnedActions(text)) pins.set(`${pin.repo}@${pin.sha}`, pin);
for (const pin of pins.values()) {
  try {
    const tags = tool("gh", [
      "api",
      `repos/${pin.repo}/releases?per_page=60`,
      "--jq",
      ".[] | select(.prerelease == false and .draft == false) | .tag_name",
    ]).split("\n");
    const choice = choose(pin.version, tags);
    if (choice.apply !== null && holdWorkflows) held.push(`${pin.repo} ${pin.version} to ${choice.apply}`);
    else if (choice.apply !== null) {
      const tag = tags.find((candidate) => candidate.replace(/^v/, "") === choice.apply) ?? `v${choice.apply}`;
      const sha = tool("gh", ["api", `repos/${pin.repo}/commits/${tag}`, "--jq", ".sha"]);
      for (const [file, text] of texts) texts.set(file, repinAction(text, pin, sha, tag));
      applied.push({ name: pin.repo, from: pin.version, to: tag });
    }
    if (choice.major !== null)
      seen.push({ name: pin.repo, kind: "action", current: pin.version, latest: choice.major });
  } catch {
    notes.push(`${pin.repo}: the release list could not be read`);
  }
}

// The Playwright image is pinned by tag and digest and must match the installed package.
const playwright = splitSpec(declared["playwright"] ?? "")?.version;
const imageLine = /(mcr\.microsoft\.com\/playwright:)v(\d+\.\d+\.\d+)(-[a-z]+)@sha256:[0-9a-f]{64}/;
const mainWorkflow = ".github/workflows/check-and-release.yml";
const mainText = texts.get(mainWorkflow) ?? "";
const image = imageLine.exec(mainText);
if (image !== null && playwright !== undefined && !holdWorkflows) {
  const newPlaywright = applied.find((item) => item.name === "playwright")?.to ?? playwright;
  if (image[2] !== newPlaywright) {
    try {
      const head = tool("curl", [
        "-sI",
        "-H",
        "Accept: application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json",
        `https://mcr.microsoft.com/v2/playwright/manifests/v${newPlaywright}${image[3] ?? ""}`,
      ]);
      const digest = /docker-content-digest:\s*(sha256:[0-9a-f]{64})/i.exec(head)?.[1];
      if (digest === undefined) throw new Error("no digest");
      texts.set(mainWorkflow, mainText.replace(imageLine, `$1v${newPlaywright}$3@${digest}`));
      applied.push({ name: "Playwright image", from: image[2] ?? "", to: newPlaywright });
    } catch {
      notes.push(`the Playwright image for ${newPlaywright} could not be resolved; CI would pin the old one`);
    }
  }
}

// Node: the newest LTS line, against the one CI sets up.
try {
  const index = (await (await fetch("https://nodejs.org/dist/index.json")).json()) as {
    version: string;
    lts: unknown;
  }[];
  const lts = Math.max(
    ...index.filter((entry) => entry.lts !== false).map((entry) => Number(/^v(\d+)/.exec(entry.version)?.[1])),
  );
  const current = /node-version:\s*(\d+)/.exec(texts.get(SETUP_ACTION) ?? "")?.[1];
  if (current !== undefined && lts > Number(current))
    seen.push({ name: "Node", kind: "node", current: `${current}.0.0`, latest: `${String(lts)}.0.0` });
} catch {
  notes.push("Node: the release list could not be read");
}

if (held.length > 0 && process.env["GITHUB_ACTIONS"] === "true")
  console.log(
    `::warning title=Updates waiting for a person::${held.join(", ")}. Run node scripts/audit/dependencies/outdated.ts --apply`,
  );

const previous = existsSync(PENDING_FILE) ? parsePending(readFileSync(PENDING_FILE, "utf8")) : [];
const pending = updatePending(previous, seen, today);
const report = renderReport(applied, pending, notes, today, held);
console.log(report);
if (reportFile !== null) writeFileSync(reportFile, report);
const summary = process.env["GITHUB_STEP_SUMMARY"];
if (summary !== undefined && summary !== "") writeFileSync(summary, report, { flag: "a" });

if (apply) {
  writeFileSync("package.json", manifestText);
  for (const [file, text] of texts) writeFileSync(file, text);
  writeFileSync(PENDING_FILE, renderPending(pending));
  if (applied.some((item) => declared[item.name] !== undefined))
    execFileSync("npm", ["install", "--ignore-scripts"], { stdio: "inherit" });
}
