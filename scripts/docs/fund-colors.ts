// Writes the fund colors into the token file, from the one rule in scripts/lib/fund-palette.ts.
// tests/scripts/lib/fund-palette.test.ts checks they are current.
import { readFileSync, writeFileSync } from "node:fs";
import { FUND_COLOR_SLOTS } from "../../src/interfaces/web/features/overview/model/fund-colors.ts";
import { withFundTokens } from "../lib/fund-tokens.ts";

const TOKENS = "src/interfaces/web/shared/tokens.css";
const before = readFileSync(TOKENS, "utf8");
const after = withFundTokens(before, FUND_COLOR_SLOTS);
if (after !== before) writeFileSync(TOKENS, after);
console.log(`${String(FUND_COLOR_SLOTS)} fund colors in ${TOKENS}${after === before ? ", already current" : ""}.`);
