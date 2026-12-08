import { optionOf } from "../../../../../core/values/collections";
import type { DeviceStorage } from "../../../shared/ui/storage/device-storage";
import { useState } from "preact/hooks";

const KEY = "foliodash.chart-choices.v1";

/** Chart choices remembered for this browser session only: the period, the point step and the line between statements. */
export type ChartChoiceKey = "range" | "points" | "line";
const KEYS: readonly ChartChoiceKey[] = ["range", "points", "line"];

const sessionStore = (): DeviceStorage => window.sessionStorage;

function readAll(open: () => DeviceStorage): Partial<Record<ChartChoiceKey, string>> {
  try {
    const parsed: unknown = JSON.parse(open().getItem(KEY) ?? "{}");
    if (typeof parsed !== "object" || parsed === null) return {};
    const stored = parsed as Record<string, unknown>;
    const choices: Partial<Record<ChartChoiceKey, string>> = {};
    for (const key of KEYS) {
      const value = stored[key];
      if (typeof value === "string") choices[key] = value;
    }
    return choices;
  } catch {
    return {};
  }
}

/** A remembered choice, or null when none is stored or it is not one of the allowed values. */
export function readChartChoice<T extends string>(
  key: ChartChoiceKey,
  allowed: readonly T[],
  open: () => DeviceStorage = sessionStore,
): T | null {
  const value = readAll(open)[key];
  return optionOf(allowed, value);
}

export function writeChartChoice(
  key: ChartChoiceKey,
  value: string | null,
  open: () => DeviceStorage = sessionStore,
): void {
  try {
    const next = Object.fromEntries(Object.entries(readAll(open)).filter(([stored]) => stored !== key));
    open().setItem(KEY, JSON.stringify(value === null ? next : { ...next, [key]: value }));
  } catch {
    // Not remembered; the choice still applies until the page closes.
  }
}

/** A chart choice that lasts for the session, across pages, periods and reloads, until the person changes it. */
export function useChartChoice<T extends string>(
  key: ChartChoiceKey,
  allowed: readonly T[],
  fallback: T,
  open: () => DeviceStorage = sessionStore,
): readonly [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => readChartChoice(key, allowed, open) ?? fallback);
  return [
    value,
    (next: T) => {
      setValue(next);
      writeChartChoice(key, next, open);
    },
  ];
}
