import { execFileSync } from "node:child_process";
import process from "node:process";

// Every rendered check CI runs, in lanes. A lane is one CI job, and the engine it needs decides where that job runs:
// Chrome lanes on the plain Linux runner, which ships Google Chrome, and WebKit and Firefox lanes in the Playwright image
// that ci.yml pins, which ships those engines with their system libraries. So no job installs a browser or a system
// package. The lanes are balanced by measured time (docs/operations/github-actions.md#lanes): rebalance them when an
// audit grows or arrives, and keep a new audit in the lane of the engine it needs.
//   npm run audit:rendered                      every lane, one after another, as CI runs them in parallel
//   npm run audit:rendered -- chrome-page-overflow   one lane
//   node scripts/audit/rendered.ts --lanes chrome    the CI matrix of one engine family (chrome or playwright)

type Engine = "chrome" | "webkit" | "firefox";
/** An npm script and the arguments passed to it after `--`. */
type Command = readonly [script: string, ...args: string[]];

interface Lane {
  readonly engine: Engine;
  readonly commands: readonly Command[];
  /** The lane records video, which needs Playwright's ffmpeg. The Playwright image has it; a Chrome lane fetches it. */
  readonly video?: true;
}

// Each lane is a runner, about 20 seconds of setup and a share of the account's concurrent jobs. With the other jobs of
// a run (build, verify, CodeQL, screenshots, site, publish) twelve lanes keep a run near sixteen jobs.
const MAX_LANES = 12;

const RECOVERY: readonly Command[] = [
  ["audit:backfill-recovery"],
  ["audit:expense-recovery"],
  ["audit:expense-restore"],
  ["audit:sale-closure"],
  ["audit:quick-import"],
  ["audit:points-control"],
  ["audit:account-outcomes"],
  ["audit:overview-signals"],
  ["audit:checkpoints"],
];

export const LANES: Readonly<Record<string, Lane>> = {
  "chrome-interactions-portfolio": { engine: "chrome", commands: [["audit:interactions", "portfolio"]] },
  "chrome-interactions-records-and-reload": {
    engine: "chrome",
    commands: [["audit:interactions", "records"], ["audit:reload-stability"]],
  },
  "chrome-interactions-phone-and-choreography": {
    engine: "chrome",
    commands: [["audit:interactions", "phone"], ["audit:choreography"]],
  },
  "chrome-accessibility-and-polish": {
    engine: "chrome",
    commands: [["audit:accessibility"], ["audit:portfolio-polish"]],
  },
  "chrome-reduced-motion-and-recovery": { engine: "chrome", commands: [["audit:reduced-motion"], ...RECOVERY] },
  "chrome-page-overflow": { engine: "chrome", commands: [["audit:page-overflow", "Chrome"]] },
  "chrome-cross-engine": {
    engine: "chrome",
    commands: [
      ["audit:cross-engine", "Chrome, Pixel"],
      ["test:browser", "--project", "chromium"],
    ],
    video: true,
  },
  "webkit-page-overflow": { engine: "webkit", commands: [["audit:page-overflow", "Safari engine"]] },
  "webkit-cross-engine": {
    engine: "webkit",
    commands: [
      ["audit:cross-engine", "Safari engine"],
      ["test:browser", "--project", "webkit"],
    ],
    video: true,
  },
  "firefox-page-overflow": { engine: "firefox", commands: [["audit:page-overflow", "Firefox"]] },
  "firefox-cross-engine": {
    engine: "firefox",
    commands: [
      ["audit:cross-engine", "Firefox"],
      ["test:browser", "--project", "firefox"],
    ],
    video: true,
  },
};

const ENGINE_NAMES: Readonly<Record<Engine, string>> = { chrome: "Chrome", webkit: "WebKit", firefox: "Firefox" };

/** "chrome-page-overflow" reads "Chrome: page overflow" as a CI job name. */
function title(name: string, lane: Lane): string {
  return `${ENGINE_NAMES[lane.engine]}: ${name.slice(lane.engine.length + 1).replaceAll("-", " ")}`;
}

/** Runs every command of every lane given, and reports each failure at the end: one failed audit never hides another. */
function run(lanes: readonly string[]): void {
  const failed: string[] = [];
  for (const name of lanes) {
    for (const [script, ...args] of LANES[name]?.commands ?? []) {
      const command = ["run", script, ...(args.length > 0 ? ["--", ...args] : [])];
      try {
        execFileSync("npm", command, { stdio: "inherit" });
      } catch {
        failed.push(`${name}: npm ${command.join(" ")}`);
      }
    }
  }
  if (failed.length > 0) {
    console.error(`Rendered audits failed:\n${failed.join("\n")}`);
    process.exitCode = 1;
  }
}

// Retired with check.yml, release-site.yml and verify.yml: the five suites those workflows still name.
const LEGACY_SUITES: Readonly<Record<string, readonly Command[]>> = {
  "interactions-portfolio": [["audit:interactions", "portfolio"]],
  "interactions-records-and-reload": [["audit:interactions", "records"], ["audit:reload-stability"]],
  "interactions-phone-and-choreography": [["audit:interactions", "phone"], ["audit:choreography"]],
  "accessibility-and-polish": [["audit:accessibility"], ["audit:portfolio-polish"], ["test:browser"]],
  "reduced-motion-and-recovery": [["audit:reduced-motion"], ...RECOVERY],
};

const [first, second] = process.argv.slice(2);
if (Object.keys(LANES).length > MAX_LANES)
  throw new Error(`Rendered audits need at most ${String(MAX_LANES)} lanes; see MAX_LANES.`);
if (first === "--lanes") {
  const family = Object.entries(LANES).filter(([, lane]) =>
    second === "chrome" ? lane.engine === "chrome" : second === "playwright" && lane.engine !== "chrome",
  );
  if (family.length === 0) throw new Error(`Unknown engine family: ${String(second)}. Use chrome or playwright.`);
  const include = family.map(([name, lane]) => ({ lane: name, title: title(name, lane), video: lane.video === true }));
  console.log(JSON.stringify({ include }));
} else if (first === "--matrix") {
  console.log(JSON.stringify({ suite: Object.keys(LEGACY_SUITES) }));
} else if (first !== undefined && LEGACY_SUITES[first] !== undefined) {
  for (const [script, ...args] of LEGACY_SUITES[first] ?? [])
    execFileSync("npm", ["run", script, ...(args.length > 0 ? ["--", ...args] : [])], { stdio: "inherit" });
} else if (first === undefined) {
  run(Object.keys(LANES));
} else if (LANES[first] !== undefined) {
  run([first]);
} else {
  throw new Error(`Unknown rendered audit lane: ${first}. Use one of ${Object.keys(LANES).join(", ")}.`);
}
