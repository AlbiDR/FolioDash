// Installs the agent aids listed in config/agent-tooling.json on this machine, opt in like the Git hooks, as plain
// skill folders for any agent that reads ~/.agents/skills. Skills come from the pinned upstream commit, are fetched into
// a fresh empty folder and only copied, never run, and a folder that is not ours is never overwritten. Nothing is added
// to the repository.
//   npm run setup:agents
//   npm run setup:agents -- --skills-dir ~/.agents/skills

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { parseConfig, SKILL_MARKER, type AgentSkill } from "./agent-tooling-policy.ts";

const config = parseConfig(readFileSync("config/agent-tooling.json", "utf8"));
const argumentsList = process.argv.slice(2);
const valuesOf = (flag: string): string[] =>
  argumentsList.flatMap((argument, index) => (argument === flag ? [argumentsList[index + 1] ?? ""] : []));
const skillsDirectory = resolve((valuesOf("--skills-dir")[0] ?? "~/.agents/skills").replace(/^~(?=\/)/, homedir()));

const installedCommit = (target: string): string | null => {
  const marker = join(target, SKILL_MARKER);
  return existsSync(marker) ? readFileSync(marker, "utf8").trim() : null;
};

/** Installs one skill; returns whether it is in place at its pin. */
const installSkill = (skill: AgentSkill): boolean => {
  const target = join(skillsDirectory, skill.name);
  if (existsSync(target) && installedCommit(target) === null) {
    console.error(`  Left alone, because it is not ours: ${target}`);
    return false;
  }
  if (installedCommit(target) === skill.commit) {
    console.log(`  ok   ${skill.name} already at ${skill.commit.slice(0, 7)}`);
    return true;
  }
  const scratch = mkdtempSync(join(tmpdir(), "foliodash-skill-"));
  try {
    const git = (...args: string[]): void => {
      execFileSync("git", ["-C", scratch, ...args], { stdio: "ignore" });
    };
    git("init", "-q");
    git("fetch", "-q", "--depth", "1", skill.repository, skill.commit);
    git("checkout", "-q", "FETCH_HEAD");
    rmSync(target, { recursive: true, force: true });
    cpSync(join(scratch, skill.path), target, { recursive: true });
    writeFileSync(join(target, SKILL_MARKER), `${skill.commit}\n`);
    console.log(`  ok   ${skill.name} installed at ${skill.commit.slice(0, 7)} in ${target}`);
    return true;
  } catch (error) {
    console.error(`  FAIL ${skill.name}: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
};

console.log(`Agent skills in ${skillsDirectory}:`);
const installed = config.skills.map(installSkill);
process.exit(installed.every(Boolean) ? 0 : 1);
