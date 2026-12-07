// Which agent aids a development machine should have, as pure functions: the pinned skill list and the judgement of
// what is already there. The setup:agents entry installs the skills; the doctor entry only reports. The list lives in
// config/agent-tooling.json.

import type { Finding } from "./doctor-policy.ts";

export interface AgentSkill {
  readonly name: string;
  readonly repository: string;
  readonly commit: string;
  readonly path: string;
}

export interface AgentToolingConfig {
  readonly skills: readonly AgentSkill[];
}

/** Marker written into an installed skill folder, so a folder that is not ours is never overwritten. */
export const SKILL_MARKER = ".installed-by-setup-agents";

const isText = (value: unknown): value is string => typeof value === "string" && value.length > 0;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** Reads and checks the configuration; a malformed list fails loudly instead of installing something half known. */
export function parseConfig(text: string): AgentToolingConfig {
  const raw: unknown = JSON.parse(text);
  if (!isRecord(raw) || !Array.isArray(raw["skills"])) throw new Error("agent-tooling.json needs a skills list");
  const skills = raw["skills"].map((entry: unknown): AgentSkill => {
    if (
      !isRecord(entry) ||
      !isText(entry["name"]) ||
      !isText(entry["repository"]) ||
      !isText(entry["path"]) ||
      !isText(entry["commit"]) ||
      !/^[0-9a-f]{40}$/.test(entry["commit"])
    )
      throw new Error("a skill needs a name, a repository, a path and a full 40 character commit");
    return { name: entry["name"], repository: entry["repository"], commit: entry["commit"], path: entry["path"] };
  });
  return { skills };
}

export function skillFinding(skills: readonly AgentSkill[], installedCommit: (name: string) => string | null): Finding {
  const behind = skills.filter((skill) => installedCommit(skill.name) !== skill.commit).map((skill) => skill.name);
  return behind.length === 0
    ? { level: "pass", name: "Agent skills", detail: "installed at their pinned commits" }
    : {
        level: "info",
        name: "Agent skills",
        detail: `${behind.join(", ")} missing or not at the pin (npm run setup:agents)`,
      };
}
