import { fundPaint } from "./fund-palette.ts";

const START = "  /* fund colors: start */\n";
const END = "  /* fund colors: end */\n";

/** The token file with its fund colors, `--fund-1` to `--fund-<count>`, as the rule gives them. */
export function withFundTokens(css: string, count: number): string {
  const start = css.indexOf(START);
  const end = css.indexOf(END);
  if (start < 0 || end < start) throw new Error("The token file has lost the marks around the fund colors.");
  const lines = Array.from({ length: count }, (_, index) => {
    const { light, dark } = fundPaint(index + 1);
    return `  --fund-${String(index + 1)}: light-dark(${light}, ${dark});\n`;
  });
  return css.slice(0, start + START.length) + lines.join("") + css.slice(end);
}
