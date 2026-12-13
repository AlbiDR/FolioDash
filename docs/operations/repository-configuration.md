# Repository configuration: variables, secrets, environments and the public-release gate

This document owns the GitHub-side configuration of FolioDash: where configuration values live, the variables and secrets contract, the policy files in the repository, the repository settings that are applied and observed, and the checks recorded before the repository became public. Related decisions: FD-011 (licence), FD-014 (deployment model), FD-016 (Apps Script sync). [GitHub Actions](github-actions.md) owns the workflow graph and its operation.

Status: **Implemented configuration contract; release and live-product acceptance remain incomplete. Repository settings were last inspected read-only on 2026-12-09 ([Settings and observed state](#6-settings-and-observed-state)); the historical release gate is not certified ([Historical public-release gate](#9-historical-public-release-gate)).**

## 1. Principle

The repository is public, as confirmed by read-only inspection on 2026-11-05. Treat every file, commit, pull request, issue and workflow log as public, because history cannot be reliably unpublished. This observation does not certify the historical release gate below. Private values live only in GitHub secrets or on the maintainer's machine. Secrets are never committed, echoed, passed on a command line or placed in a frontend build (see [Google-backed architecture §2](../architecture/google-sheets-backend.md#2-essential-correction-github-secrets-are-not-a-runtime-bridge)).

## 2. GitHub is the single source of truth for configuration

Every value that can change, whether a secret or a variable, is changed in one place: the repository's GitHub settings. Nothing is configured by editing files, a console or a person's browser. GitHub imposes one limit: a running browser cannot read GitHub, so a changed value reaches the app by re-running a workflow, which rebuilds or redeploys it. The path is always: change it on GitHub, run the workflow, and the app follows.

- **Secrets** (never in a build, a log or a file): none. The Apps Script deployment credential was removed on 2026-11-19.
- **Variables** (public-by-design locators, set on GitHub and injected by the build): the OAuth client ID, and optionally the default spreadsheet ID. They end up readable in the delivered app, so they are not credentials. Google, not secrecy, protects the data.
- **Open trade-off:** baking the spreadsheet ID into a build that becomes public names the maintainer's spreadsheet to every visitor. Access is still enforced by Google, but the maintainer may prefer to keep it as something each person enters, as the Connection page does today.
- Anything the repository cannot hold (Google console settings) is recorded in [Google setup](google-setup.md) so it can be recreated; it is not a second source of truth for values.

The web build reads the public OAuth client ID from `VITE_GOOGLE_CLIENT_ID`. Changing it requires a new release run of the Check and release workflow on the current head of `stable` (a manual run with `release` ticked), which checks and publishes the configured artifact. FD-017 selects direct Google access for new users.

## 3. Configuration contract

Names use `UPPER_SNAKE_CASE`. Each item is created only when the workflow that needs it exists. The maintainer enters secret values; an assistant never handles them. The only variable in use is `VITE_GOOGLE_CLIENT_ID` (repository).

| Name                      | Kind     | Scope                                                                      | Purpose                                                             | Created when        |
| ------------------------- | -------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------- |
| `VITE_GOOGLE_CLIENT_ID`   | Variable | Repository (read by the web build)                                         | The OAuth client ID the site signs people in with. Public by design | First hosted build  |
| `VITE_GOOGLE_WORKBOOK_ID` | Variable | Repository, only if the maintainer decides the open trade-off in section 2 | The default spreadsheet ID. Optional. It does not exist             | Maintainer decision |

Public OAuth client IDs are public by design, so they are variables and never secrets (Google-backed architecture §2). They are kept as GitHub variables, not committed files, so changing one is a settings change and a workflow run.

## 4. Policy files in the repository

| File                                                                              | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/allowed-contributors.json`                                               | The only humans whose attribution is accepted; GitHub no-reply addresses only, never a personal address                                                                                                                                                                                                                                                                                                                                                                                                             |
| `scripts/verify/project/contributors.ts`                                          | Checks all commit authors and co-authors against the approved humans, and refuses a message that credits a tool with the change, with an exception for GitHub Actions pull-request merge commits with two parents and GitHub committer metadata. `--range` checks only the commits a push sends, as the `pre-push` hook runs it. The rule lives in `attribution-policy.ts`, which the `commit-msg` hook also uses to take such credit out before a commit is made. Dependency-free, so it needs no tooling decision |
| `.github/workflows/check-and-release.yml`                                         | Runs contributor attribution through `npm run verify` on Node 22 with complete history; no separate attribution workflow                                                                                                                                                                                                                                                                                                                                                                                            |
| `scripts/verify/project/workflows.ts`                                             | Runs pinned, checksum-verified actionlint locally and in the workflow validation job; no npm dependencies required                                                                                                                                                                                                                                                                                                                                                                                                  |
| `scripts/verify/code/punctuation.ts`, `scripts/verify/code/punctuation-policy.ts` | Fails on any em dash or en dash in any tracked text file, with its file, line and column. There is no exception: use a plain hyphen, a colon, a comma or a full stop. Dependency-free. It runs as part of `npm run verify`                                                                                                                                                                                                                                                                                          |
| `.github/CODEOWNERS`                                                              | Review ownership of `.github/`, `docs/architecture/` (CleanStack and the other architecture documents) and `scripts/`                                                                                                                                                                                                                                                                                                                                                                                               |
| `.github/pull_request_template.md`                                                | Includes the conformance check against CleanStack                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `.github/SECURITY.md`, `.github/CONTRIBUTING.md`                                  | Short, and they point to the docs rather than repeat them                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

An attribution failure blocks the dependent site deployment. These files were adapted from the Playlist Tidy project; its licence headers, typography check and deployment workflows were deliberately not copied.

## 5. Workflow architecture

| Workflow or file                 | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `check-and-release.yml`          | The one workflow. It judges every push, pull request, weekly run and manual run (build, `npm run verify`, dependency audit, rendered audit lanes, README screenshots, CodeQL, and dependency review on pull requests), and publishes `stable` to Pages after every check passes. A manual run publishes only when `release` is ticked, and it publishes the branch picked in "Use workflow from" (`stable` is the default, `beta` the other long-lived branch); only a push to `stable` releases without that manual choice |
| `.github/actions/setup-project/` | The one shared setup: Node 22 and the locked packages                                                                                                                                                                                                                                                                                                                                                                                                                             |

It replaced `check.yml`, `release-site.yml` and `verify.yml` on 2026-12-09 ([GitHub Actions](github-actions.md#why-one-workflow)). [GitHub Actions](github-actions.md) owns triggers, the dependency graph, cancellation, artifact ownership, maintenance and verification limits.

## 6. Settings and observed state

Settings applied at the maintainer's request: secret scanning and push protection, Dependabot alerts, private vulnerability reporting, and the rule that every action must be pinned to a full commit SHA. A ruleset `Protect stable` blocks deleting `stable` and force-pushing to it; nobody is exempt, and a second one (`Protect beta`) covers `beta` the same way.

| Setting                                                                        | State                                                                                                              | Last observed (read-only, nothing changed) |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Repository visibility                                                          | Public                                                                                                             | 2026-11-05 and 2026-11-18                  |
| Secret scanning and push protection                                            | Enabled                                                                                                            | 2026-11-18                                 |
| Action SHA pinning                                                             | Required                                                                                                           | 2026-11-05 and 2026-11-18                  |
| Default workflow token                                                         | Read-only                                                                                                          | 2026-11-05                                 |
| `Protect stable` and `Protect beta` rulesets                                   | Active. Blocks deletion and force-push only: it requires no pull request and no status check, and nobody is exempt | 2026-11-18 and 2026-12-09                  |
| `github-pages` environment                                                     | `stable` and `beta` only; restricted to custom branch policies                                                     | 2026-11-05 and 2026-11-18                  |
| Repository auto-merge                                                          | Off; no `Auto merge` workflow exists                                                                               | 2026-12-09                                 |
| Dependabot security updates                                                    | Off, by design (below)                                                                                             | 2026-11-18                                 |
| Secret scanning for non-provider patterns, and secret-scanning validity checks | Off. Optional features the maintainer has not been asked about                                                     | 2026-11-18                                 |

Work lands by direct push to `stable` or `beta` (AGENTS.md); pull requests and required status checks are not used. The release gate, not a branch rule, keeps a failing commit off the Pages site.

**No scheduled Dependabot updates, by design.** The attribution policy rejects automated authored commits except GitHub Actions pull-request merge commits, and Dependabot's commits are bot-authored, so its pull requests fail it. Version updates are off (no `dependabot.yml`), alerts stay on, the weekly CI run audits dependencies, and updates are made by hand (a pinned action is updated by editing its SHA). Dependabot security-update pull requests are turned off in the repository settings for the same reason (decided 2026-11-02).

## 7. Environment and workflow rules

| Rule                                                                                                      | State                                                                |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| The default workflow token is read-only, and a job raises permissions only for what it needs              | In force (observed)                                                  |
| Third-party actions are pinned to a full commit SHA; dependencies are updated by reviewed changes         | In force (the setting requires SHA pinning)                          |
| Deploy workflows run only on `workflow_dispatch` or after a push to `stable`, and never on pull requests    | In force: only the `publish` job deploys, and only for a release run |
| Logs never print secrets or tokens, and debug logging stays off                                           | Proposed                                                             |
| Fork pull requests get no secrets, and approval is required before workflows run for outside contributors | Proposed; the approval setting is not recorded as checked            |

Adding required reviewers or branch rules needs its own explicit authority. The original private-repository, free-plan constraint required a maintainer-only manual workflow until environment protections were available; the repository is now public.

## 8. Removed

- The Apps Script environment `apps-script-deploy` and its `CLASPRC_JSON` secret, `APPS_SCRIPT_*` variables and `VITE_GOOGLE_SCRIPT_ID` (2026-11-19): no environment protection applies to them, and the procedure to revoke a leaked clasp token in the Google account's third-party access settings no longer applies.
- The `Auto merge` workflow, repository auto-merge and the main merge policy of 2026-11-22: the `Protect main` ruleset then required a pull request and the check `Gate / Validate README screenshots`, and the workflow requested a merge for the repository owner's pull requests (`pull_request_target`, never checking out pull-request code). None is in force; the ruleset requires neither.

## 9. Historical public-release gate

These requirements were recorded before publication. The repository is now public; no audit has established whether each requirement was satisfied, rewritten history or authorised a visibility change. Preserve the outstanding evidence rather than infer completion from visibility:

1. Licence chosen and added (FD-011).
2. The history still contains a few real example values (amounts, a quantity and account-opening dates) in tests and comments committed before 2026-11-01 16:35. They were removed from the current files, but not from earlier commits. Rewrite or squash the history, and recreate the repository if needed, before it becomes public.
3. Every commit uses the approved GitHub no-reply author address. The first commit used a personal address and must be rewritten before the switch.
4. Full history and current files scanned with a secret scanner, plus a manual check for real portfolio data, account identifiers and personal context.
5. `.Monthly Exports/` and other private folders confirmed absent from history.
6. Secret scanning and push protection enabled immediately after the switch.
7. Branch protection or a ruleset on `main`, fork-approval settings configured and checked.
8. Pages source, origin and plan decisions reviewed (FD-008).
9. Any credential that ever touched the repository, CI or a log is rotated. None is known to.

After the switch, every push is checked before it is made, because a mistake is public the moment it lands.

## 10. Renaming `main` to `stable` and `portfolio-redesign` to `beta`

The repository files already say `stable` and `beta` (the workflow's release condition and push trigger, AGENTS.md, the README badge and these pages); the settings on GitHub change in the same sitting as the rename. This section is the order to follow and is removed once it is done and the rows in section 6 carry the date.

1. On a clean checkout with nothing unpushed, rename on GitHub (Settings > Branches, or `gh api -X POST repos/AlbiDR/FolioDash/branches/main/rename -f new_name=stable`, then the same for `portfolio-redesign` to `beta`). GitHub redirects the old names for web links and retargets the default branch; it does not rewrite workflow files, and it may not carry the rulesets and the environment's branch list over, so check each of the settings below.
2. Rename the `Protect main` ruleset to `Protect stable` and make its target `stable`; add `Protect beta` with the same rules (block deletion and force-push, nobody exempt).
3. In the `github-pages` environment, set the allowed deployment branches to `stable` and `beta`. Until this is done a release run is refused by the environment.
4. In every local clone: `git branch -m main stable && git fetch origin && git branch -u origin/stable stable && git remote set-head origin -a`, and the same for `portfolio-redesign` to `beta`.
5. Bring `stable` up to date with `beta` (merge `beta` into `stable`, a normal push, no force). That push is the first one the new release condition sees, so it also proves the release path. Check that **Check and release** ran on `stable` and published.
6. Check that the README badge turns green (it follows `branch=stable`) and that a hand-started run on `beta` with `release` ticked is accepted by the environment.

Until step 5 is done the live site does not move: the old workflow on `main` still names `main`, and a push to the renamed `stable` before the merge would run that old file.
