// Draws the sub-screen mockups (a fund's page, Month by month, Checkpoints) as editable SVG and as PNG into each screen's
// `after` folder under MOCKUP_OUT (default ~/Downloads/FolioDash-UI-rebuild). `node scripts/docs/mockups/screens/render-screen-mockups.ts`.

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { buildCompressionLadder } from "./compression-ladder-mockup.ts";
import { buildCheckpointsPage } from "./checkpoints-page-mockup.ts";
import { buildCheckpointsDesktop } from "./checkpoints-desktop-mockup.ts";
import { buildExpensesDesktop } from "./expenses-desktop-mockup.ts";
import { buildExpensesPhone } from "./expenses-phone-mockup.ts";
import { buildFundDesktop } from "./fund-desktop-mockup.ts";
import { buildMonthsDesktop } from "./months-desktop-mockup.ts";
import { buildFundPage } from "./fund-page-mockup.ts";
import { buildMonthsPage, MONTH_MARKS } from "./months-page-mockup.ts";

const root = process.env["MOCKUP_OUT"] ?? join(homedir(), "Downloads", "FolioDash-UI-rebuild");
/** Where each picture goes: its screen's folder, named so it sorts after the `before` captures. */
const placeOf = (name: string): { folder: string; file: string } => {
  if (name.startsWith("expenses"))
    return { folder: "05 Expenses", file: name.endsWith("-desktop") ? "2-after-desktop" : "3-after-phone" };
  if (name === "compression-ladder") return { folder: "03 Funds", file: "6-compression-ladder" };
  if (name.endsWith("-desktop")) {
    const folder = name.startsWith("fund") ? "03 Funds" : name.startsWith("month") ? "02 MoM" : "04 Checkpoints";
    return { folder, file: "5-after-desktop" };
  }
  if (name.startsWith("fund")) return { folder: "03 Funds", file: "3-after" };
  if (name.startsWith("month"))
    return {
      folder: "02 MoM",
      file: name.endsWith("lowest-month") ? "4-after-lowest-month" : "3-after",
    };
  return { folder: "04 Checkpoints", file: "3-after" };
};
const chrome =
  process.env["CHROME_PATH"] ??
  (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "google-chrome");
const work = mkdtempSync(join(tmpdir(), "foliodash-screens-"));

const pictures: readonly {
  name: string;
  markup: string;
  height: number;
  width?: number;
}[] = [
  { name: "expenses-desktop", ...buildExpensesDesktop(), width: 1440 },
  { name: "expenses-phone", ...buildExpensesPhone() },
  { name: "fund-desktop", ...buildFundDesktop(), width: 1440 },
  { name: "month-by-month-desktop", ...buildMonthsDesktop(), width: 1440 },
  { name: "checkpoints-desktop", ...buildCheckpointsDesktop(), width: 1440 },
  { name: "compression-ladder", ...buildCompressionLadder(), width: 1440 },
  { name: "fund-page", ...buildFundPage() },
  { name: "month-by-month", ...buildMonthsPage() },
  {
    name: "month-by-month-lowest-month",
    ...buildMonthsPage(MONTH_MARKS.lowest),
  },
  { name: "checkpoints", ...buildCheckpointsPage() },
];
const only = process.env["MOCKUP_ONLY"];
try {
  for (const picture of pictures.filter((entry) => only === undefined || entry.name.startsWith(only))) {
    const { folder, file } = placeOf(picture.name);
    const out = join(root, folder);
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, `${file}.svg`), picture.markup);
    execFileSync(
      chrome,
      [
        "--headless",
        "--disable-gpu",
        "--hide-scrollbars",
        "--force-device-scale-factor=1",
        `--user-data-dir=${join(work, "profile")}`,
        `--window-size=${String(picture.width ?? 1080)},${String(picture.height)}`,
        `--screenshot=${join(out, `${file}.png`)}`,
        pathToFileURL(join(out, `${file}.svg`)).href,
      ],
      { stdio: "ignore" },
    );
    console.log(`Drew ${picture.name}, ${String(picture.width ?? 1080)}x${String(picture.height)}.`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
