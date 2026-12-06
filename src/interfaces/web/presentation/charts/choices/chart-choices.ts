import { useState } from "preact/hooks";

const KEY = "foliodash.chart-choices.v1";

/** The slice of sessionStorage used, so the behaviour can be tested and a blocked store is survivable. */
export interface ChoiceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Chart choices remembered for this browser session only: the period, the point step and the line between statements. */
export type ChartChoiceKey = "range" | "points" | "line";
const KEYS: readonly ChartChoiceKey[] = ["range", "points", "line"];

const sessionStore = (): ChoiceStorage => window.sessionStorage;

function readAll(open: () => ChoiceStorage): Partial<Record<ChartChoiceKey, string>> {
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
  open: () => ChoiceStorage = sessionStore,
): T | null {
  const value = readAll(open)[key];
  return allowed.find((option) => option === value) ?? null;
}

export function writeChartChoice(
  key: ChartChoiceKey,
  value: string | null,
  open: () => ChoiceStorage = sessionStore,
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
  open: () => ChoiceStorage = sessionStore,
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
