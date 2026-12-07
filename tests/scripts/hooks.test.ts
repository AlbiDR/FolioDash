import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { HOOK_MARKER, hookScripts } from "../../scripts/setup/hook-scripts";

const INSTALLER = resolve("scripts/setup/hooks.ts");
const MESSAGE_CHECK = resolve("scripts/verify/project/commit-message.ts");
const temporary: string[] = [];
afterEach(() => {
  for (const root of temporary.splice(0)) rmSync(root, { recursive: true, force: true });
});

function repository(): string {
  const root = mkdtempSync(join(tmpdir(), "foliodash-hooks-"));
  temporary.push(root);
  execFileSync("git", ["init", "-q"], { cwd: root });
  return root;
}
const install = (cwd: string, ...args: string[]) =>
  spawnSync(process.execPath, [INSTALLER, ...args], { cwd, encoding: "utf8" });

describe("hook scripts", () => {
  it("are marked as ours and each runs a repository script from the root", () => {
    for (const content of Object.values(hookScripts())) {
      expect(content.startsWith("#!/bin/sh\n")).toBe(true);
      expect(content).toContain(HOOK_MARKER);
    }
    expect(hookScripts()["commit-msg"]).toContain("scripts/verify/project/commit-message.ts");
    expect(hookScripts()["pre-push"]).toContain("scripts/verify/project/contributors.ts");
  });
});

describe("installer", () => {
  it("installs executable hooks, again without change, and removes only its own", () => {
    const root = repository();
    expect(install(root).status).toBe(0);
    const hook = join(root, ".git/hooks/commit-msg");
    expect(statSync(hook).mode & 0o111).not.toBe(0);
    expect(readFileSync(hook, "utf8")).toBe(hookScripts()["commit-msg"]);
    expect(install(root).status).toBe(0);
    expect(install(root, "--uninstall").status).toBe(0);
    expect(existsSync(hook)).toBe(false);
  });

  it("never overwrites a hook that is not ours", () => {
    const root = repository();
    const foreign = join(root, ".git/hooks/pre-commit");
    writeFileSync(foreign, "#!/bin/sh\necho mine\n");
    const result = install(root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("pre-commit");
    expect(readFileSync(foreign, "utf8")).toBe("#!/bin/sh\necho mine\n");
    expect(existsSync(join(root, ".git/hooks/commit-msg"))).toBe(true);
  });
});

describe("the commit-msg check a hook runs", () => {
  const check = (subject: string) => {
    const root = repository();
    const file = join(root, "MESSAGE");
    writeFileSync(file, `${subject}\n`);
    return spawnSync(process.execPath, [MESSAGE_CHECK, file], { encoding: "utf8" });
  };
  it("passes a conforming subject and fails a loose one with the reason", () => {
    expect(check("fix: close the gap").status).toBe(0);
    const bad = check("Fixed some stuff");
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain("<type>: <summary>");
  });

  it("takes an unapproved co-author out of the message and lets the commit go ahead", () => {
    const root = repository();
    const file = join(root, "MESSAGE");
    writeFileSync(file, "fix: close the gap\n\nCo-authored-by: Helper <helper@example.test>\n");
    const result = spawnSync(process.execPath, [MESSAGE_CHECK, file], { encoding: "utf8" });
    expect(result.status).toBe(0);
    expect(result.stderr).toContain("Removed from the commit message");
    expect(readFileSync(file, "utf8")).toBe("fix: close the gap\n");
  });
});

describe("the pre-push hook", () => {
  const OWNER = { name: "Owner", email: "owner@example.test" };
  // A clone with the hook, the check it runs and an approved list of one, pushing to a bare remote.
  function clone(): { readonly root: string; readonly remote: string } {
    const remote = repository();
    execFileSync("git", ["init", "-q", "--bare", join(remote, "remote.git")]);
    const root = repository();
    const checks = join(root, "scripts/verify/project");
    mkdirSync(checks, { recursive: true });
    for (const file of ["contributors.ts", "attribution-policy.ts"])
      cpSync(resolve("scripts/verify/project", file), join(checks, file));
    mkdirSync(join(root, ".github"));
    writeFileSync(
      join(root, ".github/allowed-contributors.json"),
      JSON.stringify({ humans: [{ name: OWNER.name, emails: [OWNER.email] }] }),
    );
    writeFileSync(join(root, ".git/hooks/pre-push"), hookScripts()["pre-push"] ?? "", { mode: 0o755 });
    execFileSync("git", ["remote", "add", "origin", join(remote, "remote.git")], { cwd: root });
    return { root, remote: join(remote, "remote.git") };
  }
  const commit = (root: string, message: string) =>
    execFileSync("git", ["commit", "-q", "--allow-empty", "--no-verify", "-m", message], {
      cwd: root,
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: OWNER.name,
        GIT_AUTHOR_EMAIL: OWNER.email,
        GIT_COMMITTER_NAME: OWNER.name,
        GIT_COMMITTER_EMAIL: OWNER.email,
      },
    });
  const push = (root: string) =>
    spawnSync("git", ["push", "-q", "origin", "HEAD:refs/heads/main"], { cwd: root, encoding: "utf8" });
  const remoteHead = (remote: string) =>
    spawnSync("git", ["--git-dir", remote, "rev-parse", "--verify", "-q", "main"], { encoding: "utf8" }).stdout.trim();

  it("sends approved commits and refuses one that credits anyone else, leaving the remote as it was", () => {
    const { root, remote } = clone();
    commit(root, "fix: first");
    expect(push(root).status).toBe(0);
    const pushed = remoteHead(remote);
    commit(root, "fix: second\n\nCo-authored-by: Helper <helper@example.test>");
    const refused = push(root);
    expect(refused.status).not.toBe(0);
    expect(refused.stderr).toContain("is not an approved human");
    expect(remoteHead(remote)).toBe(pushed);
  });

  it("checks every new commit of a branch the remote does not have yet", () => {
    const { root, remote } = clone();
    commit(root, "fix: first\n\nGenerated with Some Tool");
    commit(root, "fix: second");
    expect(push(root).status).not.toBe(0);
    expect(remoteHead(remote)).toBe("");
  });
});
