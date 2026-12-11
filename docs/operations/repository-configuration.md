# Repository configuration: variables, secrets, environments and the public-release gate

Status: **Implemented Actions and configuration contract; release and live-product acceptance remain incomplete. Read-only GitHub inspection on 2026-11-05 confirmed an existing Pages deployment, a main-only Pages environment and an unprotected Apps Script environment. The workflow architecture and evidence limits are recorded in [GitHub Actions](github-actions.md).**
Created: 2026-11-01  
Scope: GitHub repository settings, Actions configuration and the checks before the repository becomes public. Related decisions: FD-011 (licence), FD-014 (deployment model), FD-016 (Apps Script sync).

## 1. Principle

The repository is public as confirmed by read-only inspection on 2026-11-05. Treat every file, commit, pull request, issue and workflow log as public, because history cannot be reliably unpublished. This status observation does not certify the historical release gate in section 5. Private values live only in GitHub secrets or on the owner's machine. Secrets are never committed, echoed, passed on a command line or placed in a frontend build (see [Google-backed architecture §2](../architecture/google-sheets-backend.md#2-essential-correction-github-secrets-are-not-a-runtime-bridge)).

### 1a. GitHub is the single source of truth for configuration (owner direction, 2026-11-01)

The owner wants every value that can change, whether a secret or a variable, to be changed in one place: the repository's GitHub settings. Nothing is configured by editing files, a console, or a person's browser. This holds with one limit that GitHub imposes: a running browser cannot read GitHub, so a changed value reaches the app by re-running a workflow, which rebuilds or redeploys it. The path is always: change it on GitHub, run the workflow, and the app and script follow.

- **Secrets** (never in a build, a log or a file): none. The Apps Script deployment credential was removed on 2026-11-19.
- **Variables** (public-by-design locators, set on GitHub and injected by the build): the OAuth client ID, and optionally the default spreadsheet ID. They end up readable in the delivered app, so they are not credentials. Google, not secrecy, protects the data.
- **Trade-off to decide:** baking the spreadsheet ID into a build that becomes public names the owner's spreadsheet to every visitor. Access is still enforced by Google, but the owner may prefer to keep it as something each person enters, as the Connection page does today.
- Anything the repository cannot hold (Google console settings) is recorded in [Google setup](google-setup.md) so it can be recreated; it is not a second source of truth for values.

The web build reads the public OAuth client ID from `VITE_GOOGLE_CLIENT_ID`. Changing it requires a new release run of the Check and release workflow on current `main` (a manual run with `release` ticked), which checks and publishes the configured artifact. The Apps Script workflow and its `apps-script-deploy` environment were removed on 2026-11-19. FD-017 selects direct Google access for new users.

## 2. Configuration contract

Names use `UPPER_SNAKE_CASE`. Each item is created only when the workflow that needs it exists. The owner enters secret values; an assistant never handles them. On 2026-11-19 the only variable left is `VITE_GOOGLE_CLIENT_ID` (repository). The Apps Script variables, `VITE_GOOGLE_SCRIPT_ID` and the `CLASPRC_JSON` secret were removed with the service. `VITE_GOOGLE_WORKBOOK_ID` does not exist, by the owner-decision note in 1a.

| Name | Kind | Scope | Purpose | Created when |
|---|---|---|---|---|
| `VITE_GOOGLE_CLIENT_ID` | Variable | Repository (read by the web build) | The OAuth client ID the site signs people in with. Public by design | First hosted build |
| `VITE_GOOGLE_WORKBOOK_ID` | Variable | Repository, only if the owner decides in §1a | The default spreadsheet ID. Optional, see the trade-off in §1a | Owner decision |

Public OAuth client IDs are public by design, so they are variables and never secrets (Google-backed architecture §2). Under §1a they are kept as GitHub variables, not committed files, so changing one is a settings change and a workflow run.

## 2a. Policy files in the repository

| File | Purpose |
|---|---|
| `.github/allowed-contributors.json` | The only humans whose attribution is accepted; GitHub no-reply addresses only, never a personal address |
| `scripts/verify/project/contributors.ts` | Checks all commit authors and co-authors against the approved humans, and refuses a message that credits a tool with the change, with an exception for GitHub Actions pull-request merge commits with two parents and GitHub committer metadata. `--range` checks only the commits a push sends, as the `pre-push` hook runs it. The rule lives in `attribution-policy.ts`, which the `commit-msg` hook also uses to take such credit out before a commit is made. Dependency-free, so it needs no tooling decision |
| `.github/workflows/check-and-release.yml` | Runs contributor attribution through `npm run verify` on Node 22 with complete history; no separate attribution workflow |
| `scripts/verify/project/workflows.ts` | Runs pinned, checksum-verified actionlint locally and in the workflow validation job; no npm dependencies required |
| `scripts/verify/code/punctuation.ts`, `scripts/verify/code/punctuation-policy.ts` | Fails on any em dash or en dash in any tracked text file, with its file, line and column. There is no exception: use a plain hyphen, a colon, a comma or a full stop. Dependency-free. It runs as part of `npm run verify` |
| `.github/CODEOWNERS` | Review ownership of `.github/`, `docs/architecture/` (CleanStack and the other architecture documents) and `scripts/` |
| `.github/pull_request_template.md` | Includes the conformance check against CleanStack |
| `.github/SECURITY.md`, `.github/CONTRIBUTING.md` | Short, and they point to the docs rather than repeat them |

Attribution failure blocks the dependent site deployment. The main merge policy is in section 2b. Adapted from the Playlist Tidy project; its licence headers, typography check and deployment workflows were deliberately not copied.

## 2b. Workflow architecture (2026-12-09)

| Workflow or file | What it does |
|---|---|
| `check-and-release.yml` | The one workflow. It judges every push, pull request, weekly run and manual run (build, `npm run verify`, dependency audit, rendered audit lanes, README screenshots, CodeQL, and dependency review on pull requests), and publishes `main` to Pages after every check passes. A manual run publishes only when `release` is ticked, and it publishes the branch picked in "Use workflow from" (`main` is the default); only a push to `main` releases without that manual choice |
| `.github/actions/setup-project/` | The one shared setup: Node 22 and the locked packages |

It replaced `check.yml`, `release-site.yml` and `verify.yml` on 2026-12-09 ([GitHub Actions](github-actions.md#consolidation-2026-12-09)).

[GitHub Actions](github-actions.md) owns triggers, the dependency graph, cancellation, artifact ownership, maintenance and verification limits.

Settings applied by the owner's request: secret scanning and push protection, Dependabot alerts, private vulnerability reporting, and the rule that every action must be pinned to a full commit SHA. A ruleset `Protect main` blocks deleting `main` and force-pushing to it; nobody is exempt.

**Read-only inspection, 2026-11-18, changed nothing.** The live settings match this section: the repository is public; secret scanning and push protection are enabled; the `Protect main` ruleset is active; SHA pinning is required for actions; the `github-pages` environment is restricted to custom branch policies; and `apps-script-deploy` still has no protection rule. Three things are off and unmentioned above: Dependabot security updates (consistent with the decision below), secret scanning for non-provider patterns, and secret-scanning validity checks. The last two are optional features the owner has not been asked about.

**No scheduled Dependabot updates, by design:** the attribution policy rejects automated authored commits except GitHub Actions pull-request merge commits, and Dependabot's commits are bot-authored, so its pull requests fail it. Version updates are off (no `dependabot.yml`), alerts stay on, the weekly CI run audits dependencies, and updates are made by hand (a pinned action is updated by editing its SHA). Dependabot security-update pull requests are turned off in the repository settings (owner, 2026-11-02) for the same reason.

**Read-only inspection, 2026-12-09, changed nothing.** The `Protect main` ruleset blocks deletion and force-pushes only: it requires no pull request and no status check, and nobody is exempt. Repository auto-merge is off and no `Auto merge` workflow exists. Work lands by direct push to `main` (AGENTS.md), so the policy below is history.

**Main merge policy (2026-11-22, no longer in force):** The owner requested automatic merging to reduce pull-request interruptions. The `Protect main` ruleset still requires a pull request and the `Gate / Validate README screenshots` check against the current base. Repository auto-merge is enabled. The `Auto merge` workflow requests a merge for non-draft pull requests opened or updated by the repository owner from a branch in this repository; it never checks out pull-request code. Forks and other authors do not receive this automation. GitHub waits for the required check; other CI jobs are not currently required by the ruleset and may still be running when a merge occurs. The release workflow independently verifies and publishes the checked main revision. A failed required check, merge conflict or draft state leaves the pull request open for attention; automatic merge never bypasses those conditions.

## 3. Environment and workflow rules (proposed)

- Apps Script environment: removed on 2026-11-19 with the service, so no environment protection applies to it.
- Deploy workflows run only on `workflow_dispatch` or after merge to `main`. They never run on pull requests. The owner-only Auto merge workflow uses `pull_request_target` solely to request a merge and never checks out or executes pull-request code.
- Default workflow token is read-only (already the case). A job raises permissions only for what it needs.
- Third-party actions are pinned to a full commit SHA. Dependencies are updated by reviewed pull requests.
- Logs never print secrets or tokens, and debug logging stays off.
- Fork pull requests get no secrets. Require approval before workflows run for outside contributors.
- Revoking a leaked clasp token is done in the Google account's third-party access settings, then the secret is replaced.

## 4. Historical plan constraint

The original private/free-plan constraint required an owner-only manual workflow until environment protections were available. The repository is now public, and the Apps Script environment was removed on 2026-11-19. No repository or environment settings are changed by the Actions refactor. Adding required reviewers or branch rules needs its own explicit authority; the current owner-only workflow fallback remains in force.

## 5. Historical public-release gate (not certified by this audit)

These requirements were recorded before publication. The repository is now public; the Actions audit does not establish whether each historical requirement was satisfied, rewrite history or authorize a visibility change. Preserve the outstanding evidence rather than infer completion from visibility:

1. Licence chosen and added (FD-011).
1b. The history still contains a few real example values (amounts, a quantity and account-opening dates) in tests and comments committed before 2026-11-01 16:35. They were removed from the current files, but not from earlier commits. Rewrite or squash the history, and recreate the repository if needed, before it becomes public.
1a. Every commit uses the approved GitHub no-reply author address. The first commit used a personal address and must be rewritten before the switch.
2. Full history and current files scanned with a secret scanner, plus a manual check for real portfolio data, account identifiers and personal context.
3. `.Monthly Exports/` and other private folders confirmed absent from history.
4. Secret scanning and push protection enabled immediately after the switch.
5. Branch protection or a ruleset on `main`, fork-approval settings configured and checked.
6. Pages source, origin and plan decisions reviewed (FD-008).
7. Any credential that ever touched the repository, CI or a log is rotated. None is known to.

After the switch, every push is checked before it is made, because a mistake is public the moment it lands.
