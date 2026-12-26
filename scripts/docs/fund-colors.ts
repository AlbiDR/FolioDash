// Writes the fund colors into the token file, from the one rule in scripts/lib/fund-palette.ts. It takes a minute or two.
// tests/scripts/lib/fund-palette.test.ts checks they are current.
import { readFileSync, writeFileSync } from "node:fs";
import { FUND_COLOR_SETS, FUND_COLOR_SLOTS } from "../../src/interfaces/web/features/overview/model/fund-colors.ts";
import { fundSets, withFundTokens } from "../lib/fund-tokens.ts";

const TOKENS = "src/interfaces/web/shared/tokens.css";
const sets = fundSets(FUND_COLOR_SETS, FUND_COLOR_SLOTS);
const before = readFileSync(TOKENS, "utf8");
const after = withFundTokens(before, sets);
if (after !== before) writeFileSync(TOKENS, after);
console.log(
  `${String(FUND_COLOR_SETS)} sets of fund colors in ${TOKENS}${after === before ? ", already current" : ""}.`,
);
