import { execFileSync } from "node:child_process";
import process from "node:process";

// Five suites: each pays about a minute to start a runner and install its browser, so more suites would spend more
// runner time than they save. The suites are balanced by the times measured on 2026-11-26
// (docs/operations/github-actions.md#gate-timing-2026-11-26); rebalance them when an audit grows or is added. A manual
// Check run on macOS is still limited to five concurrent jobs, so keep this at five or fewer.
const MAX_SUITES = 5;

const suites = {
  "interactions-portfolio": ["audit:interactions -- portfolio"],
  "interactions-records-and-reload": ["audit:interactions -- records", "audit:reload-stability"],
  "interactions-phone-and-choreography": ["audit:interactions -- phone", "audit:choreography"],
  "accessibility-and-polish": ["audit:accessibility", "audit:portfolio-polish", "test:browser"],
  "reduced-motion-and-recovery": [
    "audit:reduced-motion",
    "audit:backfill-recovery",
    "audit:expense-recovery",
    "audit:expense-restore",
    "audit:sale-closure",
    "audit:quick-import",
    "audit:points-control",
    "audit:account-outcomes",
    "audit:overview-signals",
    "audit:checkpoints",
  ],
};

// The page overflow audit needs Playwright's three engines and more CPU than a rendered-suite runner has, so CI runs it as its own
// Linux job per engine (verify.yml). A local run of every suite still includes it.
const SEPARATE = ["audit:page-overflow"];

const [suite] = process.argv.slice(2);
if (suite === "--matrix") {
  if (Object.keys(suites).length > MAX_SUITES)
    throw new Error(`Rendered audits need at most ${String(MAX_SUITES)} suites; see MAX_SUITES.`);
  console.log(JSON.stringify({ suite: Object.keys(suites) }));
} else {
  const audits =
    suite === undefined
      ? [...Object.values(suites).flat(), ...SEPARATE]
      : Object.entries(suites).find(([name]) => name === suite)?.[1];
  if (audits === undefined) throw new Error(`Unknown rendered audit suite: ${String(suite)}`);
  for (const audit of audits) execFileSync("npm", ["run", ...audit.split(" ")], { stdio: "inherit" });
}
