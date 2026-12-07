import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseConfig, skillFinding } from "./agent-tooling-policy.ts";

const commit = "a".repeat(40);
const text = JSON.stringify({
  skills: [{ name: "tool", repository: "https://example.test/repo.git", commit, path: "skills/tool" }],
});

void describe("agent tooling list", () => {
  void it("reads a well formed list", () => {
    const config = parseConfig(text);
    assert.equal(config.skills[0]?.commit, commit);
  });

  void it("rejects a skill that is not pinned to a full commit", () => {
    const loose = text.replace(commit, "main");
    assert.throws(() => parseConfig(loose), /40 character commit/);
  });

  void it("rejects a list that is missing", () => {
    assert.throws(() => parseConfig("{}"), /needs a skills list/);
  });
});

void describe("agent tooling findings", () => {
  void it("compares the installed commit with the pin", () => {
    const skills = parseConfig(text).skills;
    assert.equal(skillFinding(skills, () => commit).level, "pass");
    assert.match(skillFinding(skills, () => null).detail, /tool missing/);
    assert.equal(skillFinding(skills, () => "b".repeat(40)).level, "info");
  });
});
