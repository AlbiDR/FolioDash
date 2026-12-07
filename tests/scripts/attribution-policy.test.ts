import { describe, expect, it } from "vitest";
import {
  allowedIdentities,
  attributionProblems,
  withoutUnapprovedCredit,
  type CommitRecord,
} from "../../scripts/verify/project/attribution-policy";

const allowed = allowedIdentities(JSON.stringify({ humans: [{ name: "Owner", emails: ["owner@example.test"] }] }));

const commit = (message: string, overrides: Partial<CommitRecord> = {}): CommitRecord => ({
  sha: "abc1234",
  parents: "def5678",
  authorName: "Owner",
  authorEmail: "owner@example.test",
  committerName: "Owner",
  committerEmail: "owner@example.test",
  message,
  ...overrides,
});

describe("approved identities", () => {
  it("compares addresses without case and refuses an empty or loose list", () => {
    expect(allowed.has("Owner\u0000owner@example.test")).toBe(true);
    expect(() => allowedIdentities(JSON.stringify({ humans: [] }))).toThrow(/at least one/);
    expect(() => allowedIdentities(JSON.stringify({ humans: [{ name: "Owner" }] }))).toThrow(/email/);
  });
});

describe("removing credit before a commit is made", () => {
  it("takes out a co-author who is not approved and the blank line it leaves", () => {
    const { message, removed } = withoutUnapprovedCredit(
      "fix: close the gap\n\nWhy it changed.\n\nCo-authored-by: Helper <helper@example.test>\n",
      allowed,
    );
    expect(message).toBe("fix: close the gap\n\nWhy it changed.\n");
    expect(removed).toEqual(["Co-authored-by: Helper <helper@example.test>"]);
  });

  it("matches the trailer in any case and takes out a line crediting a tool", () => {
    const { message, removed } = withoutUnapprovedCredit(
      "fix: close the gap\n\n* Generated with Some Tool (https://example.test)\n\nCO-AUTHORED-BY: Helper <h@example.test>\n",
      allowed,
    );
    expect(message).toBe("fix: close the gap\n");
    expect(removed).toHaveLength(2);
  });

  it("keeps an approved co-author, Git's comment lines and a message with nothing to remove", () => {
    const approved = "fix: close the gap\n\nCo-authored-by: Owner <OWNER@example.test>\n";
    expect(withoutUnapprovedCredit(approved, allowed)).toEqual({ message: approved, removed: [] });
    const { message } = withoutUnapprovedCredit(
      "fix: close the gap\n\nCo-authored-by: Helper <h@example.test>\n\n# Please enter the commit message.\n",
      allowed,
    );
    expect(message).toBe("fix: close the gap\n\n# Please enter the commit message.\n");
  });

  it("leaves a sentence that only mentions generating something", () => {
    const text = "feat: show the generated report\n\nThe report is generated on demand.\n";
    expect(withoutUnapprovedCredit(text, allowed).removed).toEqual([]);
  });
});

describe("refusing a commit that credits anyone else", () => {
  it("passes an approved author with no other credit", () => {
    expect(attributionProblems(commit("fix: close the gap"), allowed)).toEqual([]);
  });

  it("names an unapproved co-author, a tool credit and an automated committer", () => {
    expect(attributionProblems(commit("fix: x\n\nCo-authored-by: Helper <h@example.test>"), allowed)).toEqual([
      "abc1234: co-author Helper <h@example.test> is not an approved human.",
    ]);
    expect(attributionProblems(commit("fix: x\n\nGenerated with Some Tool"), allowed)).toEqual([
      "abc1234: the message credits a tool with writing the change.",
    ]);
    expect(
      attributionProblems(commit("fix: x", { committerName: "deploy-bot", committerEmail: "b@example.test" }), allowed),
    ).toEqual(["abc1234: committer metadata identifies automation or an AI system."]);
  });

  it("accepts GitHub's own pull-request merge commits", () => {
    const merge = commit("Merge pull request #3 from owner/branch", {
      parents: "aaa bbb",
      authorName: "github-actions[bot]",
      authorEmail: "41898282+github-actions[bot]@users.noreply.github.com",
      committerName: "GitHub",
      committerEmail: "noreply@github.com",
    });
    expect(attributionProblems(merge, allowed)).toEqual([]);
  });
});
