// Redraws the Portfolio mockup pictures in docs/design/images/ from the invented history in portfolio-mockup-data.ts.
// `npm run docs:mockups` draws each picture as SVG and has headless Chrome render it to a PNG, as web-quality.md does for
// the social banner. The PNGs are not byte-checked: the font a machine falls back to changes the pixels, not the layout.

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { buildPortfolioMockup, type MockupOptions } from "./portfolio-mockup.ts";

interface Picture {
  readonly file: string;
  readonly height: number;
  readonly options: MockupOptions;
}

const WIDTH = 1080;
const OUTPUT = resolve("docs/design/images");
/** Page coordinates of the Monthly change in gain card, with a margin above and below it. */
const GAIN_CARD = { y: 5350, height: 1414 } as const;

const PICTURES: readonly Picture[] = [
  { file: "portfolio-variant-d.png", height: 8480, options: {} },
  {
    file: "portfolio-variant-d-gain-november.png",
    height: GAIN_CARD.height,
    options: { november: true, crop: GAIN_CARD },
  },
];

const chrome =
  process.env["CHROME_PATH"] ??
  (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "google-chrome");
const work = mkdtempSync(join(tmpdir(), "foliodash-mockups-"));
try {
  for (const picture of PICTURES) {
    const source = join(work, picture.file.replace(/\.png$/, ".svg"));
    writeFileSync(source, buildPortfolioMockup(picture.options));
    execFileSync(
      chrome,
      [
        "--headless",
        "--disable-gpu",
        "--hide-scrollbars",
        "--force-device-scale-factor=1",
        `--user-data-dir=${join(work, "profile")}`,
        `--window-size=${String(WIDTH)},${String(picture.height)}`,
        `--screenshot=${join(OUTPUT, picture.file)}`,
        pathToFileURL(source).href,
      ],
      { stdio: "ignore" },
    );
    console.log(`Drew ${picture.file}, ${String(WIDTH)}x${String(picture.height)}.`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
