// The local Git hooks, as text. They are generated into .git/hooks, never tracked, so no shell script and no root
// file is added to the repository, and one install serves every worktree of the clone.

export const HOOK_MARKER = "# Installed by npm run setup:hooks (docs/architecture/cleanstack.md STD-4, STD-5).";

/**
 * Refuses a push whose new commits credit anyone but an approved human (scripts/verify/project/attribution-policy.ts):
 * the backstop for a commit made without the commit-msg hook. Git passes one line per ref; a deleted ref sends nothing,
 * and for a new ref, or one the remote moved to a commit this clone lacks, the commits checked are those no remote has.
 */
const PRE_PUSH = `#!/bin/sh
${HOOK_MARKER}
check=scripts/verify/project/contributors.ts
if ! grep -q -- "--range" "$check" 2>/dev/null; then
  echo "This checkout predates the attribution check on push; bring it up to date with origin/stable, then push again." >&2
  exit 1
fi
while read -r local_ref local_sha remote_ref remote_sha; do
  case "$local_sha" in *[!0]*) ;; *) continue ;; esac
  if expr "$remote_sha" : '.*[^0]' >/dev/null && git cat-file -e "$remote_sha^{commit}" 2>/dev/null; then
    node "$check" --range "$remote_sha..$local_sha" || exit 1
  else
    node "$check" --range "$local_sha" --not --remotes || exit 1
  fi
done
`;

/** Hook name to file content. Each runs from the repository root, where Git starts it. */
export function hookScripts(): Readonly<Record<string, string>> {
  return {
    "commit-msg": `#!/bin/sh\n${HOOK_MARKER}\nexec node scripts/verify/project/commit-message.ts "$1"\n`,
    "pre-commit": `#!/bin/sh\n${HOOK_MARKER}\nnpm run -s verify:format && npm run -s verify:structure && npm run -s verify:docs && npm run -s verify:style\n`,
    "pre-push": PRE_PUSH,
  };
}
