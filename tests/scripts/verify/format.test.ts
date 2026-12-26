import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const FORMAT = resolve("scripts/verify/code/format.ts");
const MEMORY = "node_modules/.cache/prettier/checked-files.json";

/**
 * A small language for `.note` files, well formatted when nothing surrounds the text. It records each file it formats,
 * and a file named `save-meanwhile` is saved over the note at that moment, as another session could do.
 */
const PLUGIN = `
import { appendFileSync, existsSync, renameSync } from "node:fs";
export const languages = [{ name: "note", parsers: ["note"], extensions: [".note"] }];
export const parsers = { note: { astFormat: "note", locStart: () => 0, locEnd: () => 0, parse(text, options) {
  appendFileSync("formatted.log", options.filepath.split("/").at(-1) + "\\n");
  if (existsSync("save-meanwhile")) renameSync("save-meanwhile", options.filepath);
  if (text.includes("unreadable")) throw new SyntaxError("unreadable note");
  return { text };
} } };
export const printers = { note: { print: (path) => path.node.text.trim() + "\\n" } };
`;

let folder = "";
const at = (name: string): string => join(folder, name);
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "foliodash-format-"));
  mkdirSync(at("node_modules"));
  writeFileSync(at("package.json"), "{}");
  writeFileSync(at("plugin.mjs"), PLUGIN);
  writeFileSync(at("config.json"), JSON.stringify({ plugins: ["./plugin.mjs"] }));
  writeFileSync(at("a.note"), "good\n");
  writeFileSync(at("b.note"), "also good\n");
});
afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

/** Runs the real script and gives its exit code with the files Prettier did format, not remember. */
function format(mode: "--check" | "--write"): { readonly status: number | null; readonly formatted: string[] } {
  rmSync(at("formatted.log"), { force: true });
  const { status } = spawnSync(process.execPath, [FORMAT, "--config", "config.json", mode, "*.note"], { cwd: folder });
  const log = existsSync(at("formatted.log")) ? readFileSync(at("formatted.log"), "utf8") : "";
  return { status, formatted: log.split("\n").filter(Boolean) };
}

describe("the format check's memory", () => {
  it("formats again only the files that changed", () => {
    expect(format("--check")).toEqual({ status: 0, formatted: ["a.note", "b.note"] });
    expect(format("--check")).toEqual({ status: 0, formatted: [] });
    writeFileSync(at("b.note"), "  bad\n");
    expect(format("--check")).toEqual({ status: 1, formatted: ["b.note"] });
    expect(format("--check")).toEqual({ status: 1, formatted: ["b.note"] });
    expect(readdirSync(at("node_modules/.cache/prettier"))).toEqual(["checked-files.json"]);
  });

  it.each(["--check", "--write"] as const)("does not remember a file saved while %s was reading it", (mode) => {
    writeFileSync(at("save-meanwhile"), "  bad\n");
    expect(format(mode).status).toBe(0);
    expect(readFileSync(at("a.note"), "utf8")).toBe("  bad\n");
    expect(format("--check")).toEqual({ status: 1, formatted: ["a.note"] });
  });

  it("does not remember a file that stopped being readable as good", () => {
    expect(format("--check").status).toBe(0);
    writeFileSync(at("a.note"), "unreadable\n");
    expect(format("--check").status).toBe(2);
    expect(format("--check")).toEqual({ status: 2, formatted: ["a.note"] });
  });

  it.each(["", "{", "[]", "{}", '[["1"],{"key":"9"}]'])("checks every file when the memory holds %j", (text) => {
    mkdirSync(at("node_modules/.cache/prettier"), { recursive: true });
    writeFileSync(at(MEMORY), text);
    expect(format("--check")).toEqual({ status: 0, formatted: ["a.note", "b.note"] });
    expect(format("--check")).toEqual({ status: 0, formatted: [] });
  });
});
