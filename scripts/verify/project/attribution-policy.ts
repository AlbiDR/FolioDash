// Who a commit may credit, as pure functions shared by the history check (contributors.ts), the commit-msg hook
// (commit-message.ts) and the pre-push hook. Only the approved humans in .github/allowed-contributors.json may appear as
// author, committer or co-author. The rule is an allow list, so it names no tool: anything not approved is refused.
// Dependency-free: Node built-ins only, so it runs before any tooling decision (FD-008).

interface Human {
  readonly name?: unknown;
  readonly emails?: unknown;
}

/** The approved identities, each as `name\0email` with the address in lower case. */
export function allowedIdentities(policyText: string): ReadonlySet<string> {
  const policy = JSON.parse(policyText) as { readonly humans?: unknown };
  if (!Array.isArray(policy.humans) || policy.humans.length === 0) {
    throw new Error("Contributor policy must contain at least one explicitly allowed human.");
  }
  return new Set<string>(
    (policy.humans as Human[]).flatMap(({ name, emails }) => {
      if (typeof name !== "string" || !Array.isArray(emails) || emails.length === 0) {
        throw new Error("Every allowed human requires a name and at least one email address.");
      }
      return (emails as unknown[]).map((email) => `${name}\u0000${String(email).toLowerCase()}`);
    }),
  );
}

const identity = (name: string, email: string): string => `${name.trim()}\u0000${email.trim().toLowerCase()}`;

const forbiddenAutomationIdentity =
  /(?:\b(?:ai|bot)\b|codex|copilot|chatgpt|openai|gemini|dependabot|github-actions|cursor)/iu;

const coAuthorLine = /^\s*Co-authored-by:\s*(.*?)\s*<([^>]*)>\s*$/iu;

/** A line a tool adds to say it wrote the change, such as "Generated with …", with or without a leading symbol. */
const generatedLine = /^\W*\s*generated (?:with|by|using)\b/iu;

/** One commit as Git records it. */
export interface CommitRecord {
  readonly sha: string;
  readonly parents: string;
  readonly authorName: string;
  readonly authorEmail: string;
  readonly committerName: string;
  readonly committerEmail: string;
  readonly message: string;
}

/** Why a commit's attribution breaks the policy; empty when it follows it. */
export function attributionProblems(commit: CommitRecord, allowed: ReadonlySet<string>): string[] {
  const { sha, parents, authorName, authorEmail, committerName, committerEmail, message } = commit;
  const problems: string[] = [];
  const githubMerge =
    parents.split(" ").length === 2 &&
    authorName === "github-actions[bot]" &&
    authorEmail === "41898282+github-actions[bot]@users.noreply.github.com" &&
    committerName === "GitHub" &&
    committerEmail === "noreply@github.com" &&
    /^Merge pull request #\d+ from /u.test(message);
  if (!githubMerge && !allowed.has(identity(authorName, authorEmail))) {
    problems.push(`${sha}: author ${authorName} <${authorEmail}> is not an approved human.`);
  }
  if (!githubMerge && forbiddenAutomationIdentity.test(`${authorName} ${authorEmail}`)) {
    problems.push(`${sha}: author metadata identifies automation or an AI system.`);
  }
  if (forbiddenAutomationIdentity.test(`${committerName} ${committerEmail}`)) {
    problems.push(`${sha}: committer metadata identifies automation or an AI system.`);
  }
  for (const line of message.split("\n")) {
    const match = coAuthorLine.exec(line);
    if (match === null) continue;
    const [, coAuthorName = "", coAuthorEmail = ""] = match;
    if (!allowed.has(identity(coAuthorName, coAuthorEmail))) {
      problems.push(`${sha}: co-author ${coAuthorName} <${coAuthorEmail}> is not an approved human.`);
    }
    if (forbiddenAutomationIdentity.test(`${coAuthorName} ${coAuthorEmail}`)) {
      problems.push(`${sha}: co-author metadata identifies automation or an AI system.`);
    }
  }
  if (message.split("\n").some((line) => generatedLine.test(line))) {
    problems.push(`${sha}: the message credits a tool with writing the change.`);
  }
  return problems;
}

/**
 * A commit message with every credit the policy refuses taken out: each co-author line that is not an approved human
 * and each line that credits a tool with writing the change. Git's comment lines are left as they are, and the blank
 * lines a removal leaves at the end are dropped. Returns the message and the lines removed.
 */
export function withoutUnapprovedCredit(
  message: string,
  allowed: ReadonlySet<string>,
): { readonly message: string; readonly removed: readonly string[] } {
  const removed: string[] = [];
  const lines = message.split("\n");
  // The message's final newline is not a line of its own.
  if (lines[lines.length - 1] === "") lines.pop();
  const kept = lines.filter((line) => {
    if (line.startsWith("#")) return true;
    const match = coAuthorLine.exec(line);
    const refused =
      (match !== null && !allowed.has(identity(match[1] ?? "", match[2] ?? ""))) || generatedLine.test(line);
    if (refused) removed.push(line.trim());
    return !refused;
  });
  if (removed.length === 0) return { message, removed };
  // Drop the blank lines left at the end of the text, before Git's own comment lines and the final newline.
  const firstComment = kept.findIndex((line) => line.startsWith("#"));
  const text = firstComment === -1 ? kept : kept.slice(0, firstComment);
  const comments = firstComment === -1 ? [] : kept.slice(firstComment);
  while (text.length > 0 && (text[text.length - 1] ?? "").trim() === "") text.pop();
  const body = [...text, ...(comments.length > 0 ? ["", ...comments] : [])].join("\n");
  return { message: `${body}\n`, removed };
}
