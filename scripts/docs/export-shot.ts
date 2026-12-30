// The part of capture:svg that any capture shares: with a screen open in the browser, write the page as SVG shapes
// (scripts/docs/svg/export-page.ts), take a screenshot of the same page, draw the SVG again and compare the two pixel by
// pixel. Writes <stem>.svg, <stem>.png, <stem>-differences.png, <stem>-svg-drawn.png and <stem>-report.json.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { LocalBrowser } from "../lib/local-browser.ts";
import { screenshot } from "./screen-page.ts";
import { converterScript } from "./svg/bundle.ts";
import { comparePictures, type PictureComparison } from "./svg/compare-pictures.ts";
import type { PageExport, PageView } from "./svg/export-page.ts";

/** Pixels that differ by more than this in any channel (of 255) count as different. */
const THRESHOLD = 24;
/** The share of the picture that may differ before an export is called wrong. */
export const MAX_DIFFERING = 0.005;

const percent = (share: number): string => `${(share * 100).toFixed(2)}%`;

export interface ShotResult {
  readonly svg: string;
  /** The screenshot the SVG was proved against, base64. */
  readonly png: string;
  readonly differing: number;
  readonly report: Readonly<Record<string, unknown>>;
}

/**
 * Exports what the browser shows now. `view` limits the picture to a window of the page (a panel above it, say).
 * `write: false` writes no files and returns the SVG, for a capture that puts several pages in one file.
 */
export async function exportShot(
  browser: LocalBrowser,
  output: string,
  stem: string,
  view?: PageView,
  write = true,
): Promise<ShotResult> {
  // The picture carries the app's own fonts, so it looks the same on a machine without them. The thousands mark has a
  // font of its own (tokens.css).
  const fontCss = String(
    await browser.evaluate(`(async () => {
      const face = async (file, type, format, range) => {
        const bytes = new Uint8Array(await (await fetch("/fonts/" + file)).arrayBuffer());
        let text = ""; for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
        return '@font-face{font-family:"Inter";src:url(data:font/' + type + ';base64,' + btoa(text) + ') format("' + format + '");font-weight:400 600;font-style:normal' + range + '}';
      };
      return (await face("inter-latin.woff2", "woff2", "woff2", "")) + (await face("thousands-dot.ttf", "ttf", "truetype", ";unicode-range:U+02D9"));
    })()`),
  );
  const png = await screenshot(browser);
  await browser.evaluate(await converterScript());
  const page = (await browser.evaluate(
    `__pageToSvg.exportPage(${JSON.stringify(fontCss)}${view === undefined ? "" : `, ${JSON.stringify(view)}`})`,
  )) as PageExport;
  if (view?.overlayOnly === true) {
    // A panel with nothing behind it cannot be compared with a screenshot of the page; the file that holds it proves it.
    return { svg: page.svg, png, differing: 0, report: { overlay: true, notDrawn: page.notes } };
  }
  if (write) {
    writeFileSync(join(output, `${stem}.svg`), page.svg);
    writeFileSync(join(output, `${stem}.png`), Buffer.from(png, "base64"));
  }
  const result = (await browser.evaluateWith(comparePictures, page.svg, png, THRESHOLD)) as PictureComparison;
  if (write) {
    writeFileSync(join(output, `${stem}-differences.png`), Buffer.from(result.map.split(",")[1] ?? "", "base64"));
    writeFileSync(join(output, `${stem}-svg-drawn.png`), Buffer.from(result.drawn.split(",")[1] ?? "", "base64"));
  }
  const report = {
    picture: `${String(result.width)}x${String(result.height)}px`,
    differing: percent(result.differing),
    strictDiffering: percent(result.strictDiffering),
    meanDifference: Number(result.meanDifference.toFixed(3)),
    worstBands: result.bands
      .map((share, index) => ({ rows: `${String(index * result.band)}-${String((index + 1) * result.band)}`, share }))
      .filter((entry) => entry.share > 0.02)
      .map((entry) => `${entry.rows}: ${percent(entry.share)}`),
    hotspots: result.hotspots.map((spot) => `x${String(spot.x)} y${String(spot.y)}: ${percent(spot.share)}`),
    notDrawn: page.notes,
  };
  if (write) writeFileSync(join(output, `${stem}-report.json`), `${JSON.stringify(report, null, 2)}\n`);
  return { svg: page.svg, png, differing: result.differing, report };
}

export { percent };
