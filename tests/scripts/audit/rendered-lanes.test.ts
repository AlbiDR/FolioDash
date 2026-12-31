import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { describe, expect, it } from "vitest";

interface Include {
  readonly lane: string;
  readonly title: string;
}
const matrix = (...args: string[]): Include[] =>
  (
    JSON.parse(execFileSync("node", ["scripts/audit/rendered.ts", "--lanes", ...args], { encoding: "utf8" })) as {
      include: Include[];
    }
  ).include;

/** Every command the lanes run, taken from the runner itself with an npm that only prints what it was asked to do. */
function commandsOfEveryLane(): string[] {
  const folder = mkdtempSync(join(tmpdir(), "foliodash-lanes-"));
  try {
    writeFileSync(join(folder, "npm"), '#!/bin/sh\necho "$*"\n', { mode: 0o755 });
    return execFileSync("node", ["scripts/audit/rendered.ts"], {
      encoding: "utf8",
      env: { ...process.env, PATH: `${folder}${delimiter}${process.env["PATH"] ?? ""}` },
    })
      .split("\n")
      .filter((line) => line.startsWith("run "));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

describe("the CI lanes", () => {
  it("run every audit once, however they are grouped", () => {
    const inEachEngine = (script: string, names: readonly string[]): string[] =>
      names.map((name) => `run ${script} -- ${name}`);
    expect(commandsOfEveryLane().sort()).toEqual(
      [
        ...inEachEngine("audit:interactions", ["portfolio", "records", "phone"]),
        ...inEachEngine("audit:page-overflow", ["Chrome", "Safari engine", "Firefox"]),
        ...inEachEngine("audit:cross-engine", [
          "Chrome, Pixel",
          "Safari engine, desktop",
          "Safari engine, iPhone",
          "Firefox",
        ]),
        ...inEachEngine("audit:hover-frames", ["Chrome", "Safari engine"]),
        "run audit:page-arrival",
        ...inEachEngine("audit:page-loading", ["Chrome", "Safari engine"]),
        ...inEachEngine("audit:app-update", ["Chrome", "Safari engine"]),
        ...inEachEngine("test:browser", ["--project chromium", "--project webkit", "--project firefox"]),
        "run audit:reload-stability",
        "run audit:accessibility",
        "run audit:portfolio-polish",
        "run audit:reduced-motion",
        "run audit:choreography",
        "run audit:unfinished-import",
        "run audit:expense-recovery",
        "run audit:expense-restore",
        "run audit:sale-closure",
        "run audit:quick-import",
        "run audit:points-control",
        "run audit:account-outcomes",
        "run audit:overview-signals",
        "run audit:checkpoints",
      ].sort(),
    );
  });
});

describe("the CI lane matrices", () => {
  it("lists the Firefox lanes unless a push or a release leaves them out", () => {
    const all = matrix("playwright").map((item) => item.lane);
    const quick = matrix("playwright", "--without", "firefox").map((item) => item.lane);
    expect(all.filter((name) => name.startsWith("firefox-"))).toHaveLength(2);
    expect(quick.some((name) => name.startsWith("firefox-"))).toBe(false);
    expect(quick.every((name) => all.includes(name))).toBe(true);
    expect(quick.length).toBeGreaterThan(0);
  });

  it("keeps Chrome whole and names every lane as a job", () => {
    const chrome = matrix("chrome");
    expect(chrome.length).toBeGreaterThan(0);
    for (const item of [...chrome, ...matrix("playwright")]) expect(item.title).toMatch(/^(Chrome|WebKit|Firefox): \S/);
  });

  it("names, between the Safari lanes, every Safari profile of the cross-engine audit", () => {
    const profiles = [
      ...readFileSync("scripts/audit/browsers/cross-engine.ts", "utf8").matchAll(/name: "(Safari engine, [^"]+)"/gu),
    ].map((match) => match[1] ?? "");
    const asked = commandsOfEveryLane().flatMap((command) => /cross-engine -- (Safari.+)$/u.exec(command)?.[1] ?? []);
    expect(profiles.length).toBeGreaterThan(0);
    for (const profile of profiles) expect(asked.filter((name) => profile.includes(name))).toHaveLength(1);
  });
});
