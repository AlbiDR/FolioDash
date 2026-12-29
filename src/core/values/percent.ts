import { MINUS_SIGN, groupThousands } from "./signs";

/**
 * Display only. A ratio such as 0.1111 becomes `11,11%`, in Italian notation with no space before the sign.
 * Null means the figure is unavailable and shows a dash; it is never zero. `whole` rounds to a whole percent (`11%`),
 * for a share shown beside the exact amount it describes.
 */
export function formatPercent(
  ratio: number | null,
  options: { readonly signed?: boolean; readonly whole?: boolean } = {},
): string {
  if (ratio === null || !Number.isFinite(ratio)) return "-";
  if (options.whole === true) {
    const rounded = Math.round(Math.abs(ratio) * 100);
    const digits = groupThousands(String(rounded));
    const mark = rounded === 0 ? "" : ratio < 0 ? MINUS_SIGN : options.signed === true ? "+" : "";
    return `${mark}${digits}%`;
  }
  const hundredths = Math.round(Math.abs(ratio) * 10_000);
  const whole = groupThousands(String(Math.floor(hundredths / 100)));
  const fraction = String(hundredths % 100).padStart(2, "0");
  const sign = hundredths === 0 ? "" : ratio < 0 ? MINUS_SIGN : options.signed === true ? "+" : "";
  return `${sign}${whole},${fraction}%`;
}
