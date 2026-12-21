// Collects the exports of one screen on several devices and themes and writes them as one SVG, side by side (the
// platforms in a row, the themes as rows), so a redesign is made on all of them in one file. A group of one panel is
// written exactly as capture:svg always wrote it. Each panel keeps its own proof against its screenshot.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { LocalBrowser } from "../lib/local-browser.ts";
import { exportShot, percent, type ShotResult } from "./export-shot.ts";
import { DEVICES, SCREENS, THEMES, type Device, type Screen, type Theme } from "./screen-page.ts";
import type { OpenPopup } from "./popups.ts";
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
  /** Set for a popup's panel, which sits under the page's panels in the file, drawn without the page behind it. */
  readonly overlay?: { readonly name: string; readonly title: string; readonly region: Region };
}

export interface Region {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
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
  // The popups in the order they were first seen; each gets a row under the page, in every theme.
  const popups = [...new Set(shots.flatMap((shot) => (shot.overlay === undefined ? [] : [shot.overlay.name])))];
  const panels = shots.map((shot) => {
    const prefix = pairedThemes ? `${shot.device.name}-${shot.theme}` : shot.device.name;
    const base = `${shot.device.name === "phone" ? "Phone" : "Desktop"}, ${String(shot.device.width)} px, ${shot.theme}`;
    return {
      id: shot.overlay === undefined ? prefix : `${prefix}-popup-${shot.overlay.name}`,
      label: shot.overlay === undefined ? base : shot.overlay.title,
      block: themes.indexOf(shot.theme),
      row: shot.overlay === undefined ? 0 : 1 + popups.indexOf(shot.overlay.name),
      svg: shot.svg,
    };
  });
  const { svg, width, height, boxes } = combinePanels(panels);
  const broken = brokenReferences(svg);
  if (broken.length > 0) throw new Error(`${stem} points at ids it does not define: ${broken.slice(0, 5).join(", ")}.`);
  // The file as a whole is proved too: each panel, cut out of the combined picture, against its own screenshot.
  const shares = (await browser.evaluateWith(
    comparePanels,
    svg,
    [...boxes],
    shots.map((shot) => shot.png),
    shots.map((shot) => shot.overlay?.region ?? null),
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
  /** `--style=<name>`: names a paired file `<screen>-<name>` in place of the devices and themes it holds. */
  readonly style?: string;
}

/**
 * Reads `[screen|all] [phone|desktop|pair|all] [light|dark|pair|all] [--style=<name>]`. `pair` puts every device (or theme) side by side in
 * one file, `all` writes each on its own, and a name writes that one. Devices pair by default, the theme is dark.
 */
export function parseSelection(command: string, allArguments: readonly string[]): Selection {
  const argv = allArguments.filter((argument) => !argument.startsWith("--style="));
  const style = allArguments.find((argument) => argument.startsWith("--style="))?.slice("--style=".length);
  if (style !== undefined && !/^[a-z0-9]+(-[a-z0-9]+)*$/u.test(style))
    throw new Error("--style names a look in lower case letters, digits and hyphens, such as --style=live.");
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
  const groups = devices.flatMap((d) => themes.map((t) => ({ devices: d, themes: t })));
  if (style !== undefined && groups.length > 1)
    throw new Error(
      "--style names one file per screen, so it needs one group: pair (or one name) for the device and the theme.",
    );
  return { screens, groups, ...(style === undefined ? {} : { style }) };
}

export interface Capturer {
  readonly screen: Screen;
  readonly device: Device;
  readonly theme: Theme;
  /** Exports the page as it is now under `name` (empty for the screen itself), proved against its screenshot. */
  readonly shoot: (name: string, view?: PageView) => Promise<ShotResult>;
  /** Adds the popup that is open to the screen's file, drawn as its panel and backdrop alone. */
  readonly attach: (popup: OpenPopup) => Promise<void>;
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
    /** Popups are attached to the screen's file, so even a file of one page and one theme is combined. */
    readonly withPopups?: boolean;
    readonly capture: (capturer: Capturer) => Promise<void>;
  },
): Promise<{ readonly written: number; readonly failures: readonly string[] }> {
  const failures: string[] = [];
  let written = 0;
  for (const screen of options.selection.screens) {
    for (const group of options.selection.groups) {
      const single = group.devices.length === 1 && group.themes.length === 1 && options.withPopups !== true;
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
          const attach = async (popup: OpenPopup): Promise<void> => {
            const shot = await exportShot(browser, options.output, "", { ...popup.view, overlayOnly: true }, false);
            grouped.set("", [
              ...(grouped.get("") ?? []),
              { device, theme, ...shot, overlay: { name: popup.name, title: popup.title, region: popup.region } },
            ]);
          };
          await options.capture({ screen, device, theme, shoot, attach });
        }
      }
      for (const [name, shots] of grouped) {
        const pages = shots.filter((shot) => shot.overlay === undefined);
        const expected = group.devices.length * group.themes.length;
        if (pages.length < expected)
          console.log(
            `${name === "" ? screen.name : name}: only ${String(pages.length)} of ${String(expected)} panels exist.`,
          );
        await writePair(
          browser,
          options.output,
          `${screen.name}-${options.selection.style ?? groupName(group.devices, group.themes)}${name === "" ? "" : `--${name}`}`,
          shots,
          COMBINED_LIMIT,
        );
        written += 1;
      }
    }
  }
  return { written, failures };
}
