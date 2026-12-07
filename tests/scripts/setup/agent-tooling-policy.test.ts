import { describe, expect, it } from "vitest";
import { parseConfig, skillFinding } from "../../../scripts/setup/agent-tooling-policy.ts";

const commit = "a".repeat(40);
const text = JSON.stringify({
  skills: [{ name: "tool", repository: "https://example.test/repo.git", commit, path: "skills/tool" }],
});

describe("agent tooling list", () => {
  it("reads a well formed list", () => {
    const config = parseConfig(text);
    expect(config.skills[0]?.commit).toBe(commit);
  });

  it("rejects a skill that is not pinned to a full commit", () => {
    const loose = text.replace(commit, "main");
    expect(() => parseConfig(loose)).toThrow(/40 character commit/);
  });

  it("rejects a list that is missing", () => {
    expect(() => parseConfig("{}")).toThrow(/needs a skills list/);
  });
});

describe("agent tooling findings", () => {
  it("compares the installed commit with the pin", () => {
    const skills = parseConfig(text).skills;
    expect(skillFinding(skills, () => commit).level).toBe("pass");
    expect(skillFinding(skills, () => null).detail).toMatch(/tool missing/);
    expect(skillFinding(skills, () => "b".repeat(40)).level).toBe("info");
  });
});
