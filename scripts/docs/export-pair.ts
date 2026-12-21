// Collects the exports of one screen on several devices and themes and writes them as one SVG, side by side (the
// platforms in a row, the themes as rows), so a redesign is made on all of them in one file. A group of one panel is
// written exactly as capture:svg always wrote it. Each panel keeps its own proof against its screenshot.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { LocalBrowser } from "../lib/local-browser.ts";
import { exportShot, percent, type ShotResult } from "./export-shot.ts";
import { DEVICES, SCREENS, THEMES, type Device, type Screen, type Theme } from "./screen-page.ts";
import type { PageView } from "./svg/export-page.ts";
import { brokenReferences, combinePanels } from "./svg/combine.ts";
import { comparePanels } from "./svg/compare-panels.ts";
import { renderSvg } from "./svg/render-svg.ts";

/** The same difference threshold export-shot.ts uses. */
const PANEL_THRESHOLD = 24;

/**
 * How much of a panel may differ once combined. This comparison allows no pixel of slack (the one on each page allows
 * one), so it is looser; it is there to catch a panel that is blank, shifted or missing, which differs by far more.
 */
const COMBINED_LIMIT = 0.05;

export interface PanelShot {
  readonly device: Device;
  readonly theme: Theme;
  readonly svg: string;
  readonly png: string;
  readonly differing: number;
  readonly report: Readonly<Record<string, unknown>>;
}

/** The part of a file name for the devices and themes in a file: one name, or all of them joined when paired. */
export function groupName(devices: readonly Device[], themes: readonly Theme[]): string {
  return `${devices.map((device) => device.name).join("-")}-${themes.join("-")}`;
}

/** Writes `shots` (one entry per device and theme) as `<stem>.svg`, a PNG of it and a report naming each panel's proof. */
export async function writePair(
  browser: LocalBrowser,
  output: string,
  stem: string,
  shots: readonly PanelShot[],
  limit: number,
): Promise<void> {
  const themes = [...new Set(shots.map((shot) => shot.theme))];
  const pairedThemes = themes.length > 1;
  const panels = shots.map((shot) => ({
    id: pairedThemes ? `${shot.device.name}-${shot.theme}` : shot.device.name,
    label: `${shot.device.name === "phone" ? "Phone" : "Desktop"}, ${String(shot.device.width)} px, ${shot.theme}`,
    row: themes.indexOf(shot.theme),
    svg: shot.svg,
  }));
  const { svg, width, height, boxes } = combinePanels(panels);
  const broken = brokenReferences(svg);
  if (broken.length > 0) throw new Error(`${stem} points at ids it does not define: ${broken.slice(0, 5).join(", ")}.`);
  // The file as a whole is proved too: each panel, cut out of the combined picture, against its own screenshot.
  const shares = (await browser.evaluateWith(
    comparePanels,
    svg,
    [...boxes],
    shots.map((shot) => shot.png),
    PANEL_THRESHOLD,
  )) as number[];
  writeFileSync(join(output, `${stem}.svg`), svg);
  const png = String(await browser.evaluateWith(renderSvg, svg, width, height, 2));
  writeFileSync(join(output, `${stem}.png`), Buffer.from(png.split(",")[1] ?? "", "base64"));
  const report = Object.fromEntries(
    shots.map((shot, index) => [
      panels[index]?.id ?? "",
      { ...shot.report, combinedDiffering: percent(shares[index] ?? 0) },
    ]),
  );
  writeFileSync(join(output, `${stem}-report.json`), `${JSON.stringify(report, null, 2)}\n`);
  const worst = shares.findIndex((share) => share > limit);
  if (worst >= 0)
    throw new Error(
      `${stem}: panel ${panels[worst]?.id ?? ""} differs by ${percent(shares[worst] ?? 0)} once combined.`,
    );
}

/** The devices and themes that share one file. A group of one device and one theme is a file of its own page. */
export interface Group {
  readonly devices: readonly Device[];
  readonly themes: readonly Theme[];
}

export interface Selection {
  readonly screens: readonly Screen[];
  readonly groups: readonly Group[];
}

/**
 * Reads `[screen|all] [phone|desktop|pair|all] [light|dark|pair|all]`. `pair` puts every device (or theme) side by side in
 * one file, `all` writes each on its own, and a name writes that one. Devices pair by default, the theme is dark.
 */
export function parseSelection(command: string, argv: readonly string[]): Selection {
  const [screenName = "portfolio", deviceName = "pair", themeName = "dark"] = argv;
  const screens = screenName === "all" ? SCREENS : SCREENS.filter((entry) => entry.name === screenName);
  const split = <Item>(choice: string, items: readonly Item[], is: (item: Item) => boolean): Item[][] =>
    choice === "pair"
      ? [[...items]]
      : choice === "all"
        ? items.map((item) => [item])
        : items.filter(is).map((item) => [item]);
  const devices = split(deviceName, DEVICES, (item) => item.name === deviceName);
  const themes = split(themeName, THEMES, (item) => item === themeName);
  if (screens.length === 0 || devices.length === 0 || themes.length === 0)
    throw new Error(
      `Usage: npm run ${command} [all|${SCREENS.map((entry) => entry.name).join("|")}] [pair|all|phone|desktop] [pair|all|light|dark]`,
    );
  return { screens, groups: devices.flatMap((d) => themes.map((t) => ({ devices: d, themes: t }))) };
}

export interface Capturer {
  readonly screen: Screen;
  readonly device: Device;
  readonly theme: Theme;
  /** Exports the page as it is now under `name` (empty for the screen itself), proved against its screenshot. */
  readonly shoot: (name: string, view?: PageView) => Promise<ShotResult>;
}

/**
 * Runs `capture` for every screen, device and theme in each group and writes what it shoots: one file per name per group,
 * with a group's panels side by side. Returns how many files it wrote and which went over `limit`.
 */
export async function runGroups(
  browser: LocalBrowser,
  options: {
    readonly output: string;
    readonly selection: Selection;
    readonly limit: number;
    readonly capture: (capturer: Capturer) => Promise<void>;
  },
): Promise<{ readonly written: number; readonly failures: readonly string[] }> {
  const failures: string[] = [];
  let written = 0;
  for (const screen of options.selection.screens) {
    for (const group of options.selection.groups) {
      const single = group.devices.length === 1 && group.themes.length === 1;
      const grouped = new Map<string, PanelShot[]>();
      for (const theme of group.themes) {
        for (const device of group.devices) {
          const shoot = async (name: string, view?: PageView): Promise<ShotResult> => {
            const suffix = name === "" ? "" : `--${name}`;
            const stem = `${screen.name}-${device.name}-${theme}${suffix}`;
            const shot = await exportShot(browser, options.output, stem, view, single);
            const over = shot.differing > options.limit;
            console.log(`${stem}: ${percent(shot.differing)} differ (${over ? "DIFFERS" : "ok"})`);
            if (over) failures.push(`${stem} ${percent(shot.differing)}`);
            if (single) written += 1;
            else grouped.set(name, [...(grouped.get(name) ?? []), { device, theme, ...shot }]);
            return shot;
          };
          await options.capture({ screen, device, theme, shoot });
        }
      }
      for (const [name, shots] of grouped) {
        const expected = group.devices.length * group.themes.length;
        if (shots.length < expected)
          console.log(
            `${name === "" ? screen.name : name}: only ${String(shots.length)} of ${String(expected)} panels exist.`,
          );
        await writePair(
          browser,
          options.output,
          `${screen.name}-${groupName(group.devices, group.themes)}${name === "" ? "" : `--${name}`}`,
          shots,
          COMBINED_LIMIT,
        );
        written += 1;
      }
    }
  }
  return { written, failures };
}
