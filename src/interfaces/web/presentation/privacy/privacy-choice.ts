import type { DeviceStorage } from "../../shared/ui/storage/device-storage";
import { type EuroCents, formatEuro, formatSignedEuro } from "../../../../core/values/money";

const KEY = "foliodash.privacy.v1";

/**
 * Amounts are hidden unless the person chose to show them. Hidden is the default
 * because the screen holds bank data and may be seen by others. Only the choice
 * is remembered, on this device, never any figure.
 */
export function readPrivacyChoice(open: () => DeviceStorage): boolean {
  try {
    return open().getItem(KEY) !== "shown";
  } catch {
    return true;
  }
}

export function writePrivacyChoice(open: () => DeviceStorage, hidden: boolean): void {
  try {
    open().setItem(KEY, hidden ? "hidden" : "shown");
  } catch {
    // Not remembered; the screen still works.
  }
}

export const MASK = "••••";

/**
 * Replaces the digits and separators of an already formatted amount with the mask.
 * The currency symbol, sign and spacing are kept: only the number is hidden.
 */
export function maskNumbers(formatted: string): string {
  return formatted.replace(/[\d.,\u02d9]+/u, MASK);
}

/** Formats a chart value without exposing digits when privacy hiding is active. */
export function visibleFormatter(hidden: boolean, format: (value: number) => string): (value: number) => string {
  return (value) => (hidden ? maskNumbers(format(value)) : format(value));
}

/**
 * An axis tick while amounts are hidden: the mask alone. An abbreviated tick such as "12,5k" keeps its suffix under
 * maskNumbers, which would still tell the size of the portfolio.
 */
export function axisLabelText(label: string, hidden: boolean): string {
  return hidden ? MASK : label;
}

/**
 * Text for an amount, with its number hidden when asked. Percentages never go through this: they reveal no amount.
 *
 * @catalogue Amounts and privacy
 * @instead formatting an amount to text without the privacy choice
 */
export function amountText(cents: EuroCents, hidden: boolean, signed = false): string {
  const formatted = signed ? formatSignedEuro(cents) : formatEuro(cents);
  return hidden ? maskNumbers(formatted) : formatted;
}
