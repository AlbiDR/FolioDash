// Writes the fund colors of the app, from the one rule in scripts/lib/fund-palette.ts. It takes a minute or two.
// tests/scripts/lib/fund-palette.test.ts checks they are current.
import { readFileSync, writeFileSync } from "node:fs";
import { fundSets, fundTable } from "../lib/fund-table.ts";

const TABLE = "src/interfaces/web/presentation/fund-sets.ts";
const table = fundTable(fundSets());
const current = readFileSync(TABLE, "utf8") === table;
if (!current) writeFileSync(TABLE, table);
console.log(`The sets of fund colors in ${TABLE}${current ? " are already current" : ""}.`);
