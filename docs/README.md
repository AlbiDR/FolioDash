# Documentation map

Each rule has one authoritative home. Other documents link to that home rather than maintain competing definitions. Start with the CleanStack architecture, then the group that matches the work.

## Architecture

What the system is, its boundaries and its invariants.

| Document                                                            | Covers                                                                                                                                                                                         |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [CleanStack architecture](architecture/cleanstack.md)               | The authoritative reference: scope, principles, layers and dependency law, financial and import contracts, writes, privacy, offline, backup, interface contracts and the engineering standards |
| [Naming and structure contract](architecture/naming-contract.md)    | File, folder, command and tag names, size limits, the shared vocabulary and the ratchet that enforces them                                                                                     |
| [Repository map](architecture/repository-map.md)                    | Generated folder tree and layer dependency diagram, taken from the real files and imports                                                                                                      |
| [Google-backed architecture](architecture/google-sheets-backend.md) | Direct browser access to the user's own spreadsheet, data boundaries, runtime proof gates                                                                                                      |
| [Fideuram XLSX layout v1](architecture/fideuram-xlsx-layout.md)     | The observed bank export layout, cell formats, reconciliation relations and bank-adapter rules                                                                                                 |

## Design

How the interface looks, moves and is organised.

### System and contracts

| Document                                               | Covers                                                                                                                           |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| [Shared components](design/components.md)              | Every shared component, generated from the code, and the rule that each piece exists once: who owns what, when to make a new one |
| [UI system](design/ui-system.md)                       | The rules of the interface that hold today, numbered (`UI-1` to `UI-54`), with what checks each one                              |
| [UI history](design/ui-history.md)                     | The former UI system page: what was decided, why, what was measured and what was refused                                         |
| [Interaction coverage](design/interaction-coverage.md) | The feedback contract for every control, the source inventory and the state-by-state coverage                                    |
| [Motion layer](design/motion-layer.md)                 | Shared motion primitives, stylesheet owners and the proof a motion change needs                                                  |
| [Polished by default](design/polished-by-default.md)   | Motion by role as the default authoring layer: the audit, the eight phases and their decisions                                   |

### References and studies

| Document                                                 | Covers                                                                                                                      |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| [Astryx reference](design/astryx-reference.md)           | The recurring external design reference, adaptation rules and the pattern register                                          |
| [Component sources](design/component-sources.md)         | The find-before-you-build rule, the approved component libraries and their licence notices                                  |
| [Design studies](design/design-studies.md)               | What the chart look and Portfolio composition studies compared, what was chosen or rejected, and lessons for the next study |
| [Chart history journey](design/chart-history-journey.md) | Recorded points, optional illustrated gaps, the journey, motion and verification                                            |
| [Elevation scale proposal](design/elevation-proposal.md) | A layered shadow scale for floating surfaces only, the audit behind it, open questions and the proof a change needs         |

### The Portfolio screen

| Document                                                         | Covers                                                                                                                                     |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| [Portfolio mobile redesign](design/portfolio-mobile-redesign.md) | The card order, shared card rules, colour and nicknames, each card's content, rejected treatments, settled conflicts and open items; built |
| [Mockup workflow](design/mockup-workflow.md)                     | How a screen is designed on pictures before it is built, and the command that redraws them                                                 |

The design file itself is built from `design/`; its README there explains the build and the checks.

## Operations

How the project is run, verified, configured and released.

### Product behaviour

| Document                                                           | Covers                                                                                                                         |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| [Work expenses](operations/work-expenses.md)                       | The tracker's scope, day meanings, reporting definitions, checked Google records, backup and recovery, and evidence            |
| [Starting from Excel history](operations/importing-history.md)     | Multiple bank exports, one-statement-per-sheet workbooks, review, confirmation and interrupted-save recovery                   |
| [Demo mode](operations/demo-mode.md)                               | The made-up Google account: how it starts, what it can show, and what keeps it apart from a person's own data                  |
| [FolioDash Beta and Dev](operations/local-apps.md)                 | The two apps installed from this machine: the finished build and the source being edited, what each keeps apart and its limits |
| [Checkpoints](operations/checkpoints.md)                           | Value-only checkpoints: what they are, where they are stored, saving and recovery                                              |
| [Spreadsheet organization](operations/spreadsheet-organization.md) | Cell formatting, duplicate consolidation and versioned maintenance of the workbook views                                       |
| [Installable app](operations/pwa.md)                               | Manifest, icons, service worker, offline behaviour and what is verified                                                        |
| [Privacy policy evidence](operations/privacy-policy.md)            | The evidence behind each claim on the published privacy page                                                                   |

### Google and onboarding

| Document                                                               | Covers                                                                                        |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [Google setup](operations/google-setup.md)                             | Setting up a Google account for a synthetic proof, the remembered connection and its evidence |
| [Synthetic onboarding acceptance](operations/onboarding-acceptance.md) | Generated test files, the isolated local Google test build, expected results and evidence     |

### Quality and verification

| Document                                                                          | Covers                                                                                                           |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| [Web quality contract](operations/web-quality.md)                                 | User journeys, accessibility, charts, errors, performance, security and the release evidence gate                |
| [Content Security Policy](operations/content-security-policy.md)                  | What the built app may load and where it may send data, why, how it is checked and its limits                    |
| [Testing](operations/testing.md)                                                  | What each check proves and where it runs, the ratchets, property tests and the mutation measurement              |
| [Microanimations and interactions](operations/interactions.md)                    | The motion touchpoints, shared surface feedback and reduced-motion verification                                  |
| [Checking motion on browsers and real devices](operations/motion-device-guide.md) | The checks, matrix, settings and results table for Safari, Firefox, phones, screen readers and the installed app |
| [Lighthouse verification](operations/lighthouse.md)                               | Audit settings, startup loading changes and measured evidence                                                    |
| [Growth assessment](operations/scalability.md)                                    | The synthetic history benchmark, bottlenecks and remaining capacity limits                                       |

### Repository and delivery

| Document                                                           | Covers                                                                                  |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| [Repository policy](operations/repository-policy.md)               | Executable root and import rules, content ownership, commands and enforcement limits    |
| [Repository configuration](operations/repository-configuration.md) | GitHub variables, secrets, settings and the public-release gate                         |
| [GitHub Actions](operations/github-actions.md)                     | The one workflow, Check and release: jobs, audit lanes, artifacts and deployment guards |
| [Dependency maintenance](operations/dependencies.md)               | Security override rationale, removal conditions and dependency verification             |

## Authority and amendment

The CleanStack ADR is the canonical architecture proposal. Once accepted, subordinate documents and implementation must conform to it. An amendment must identify affected rules, consequences, tests and migration needs. An accepted historical decision is superseded explicitly, not silently rewritten.

The storage backend is the user's own Google Sheets, reached directly from the browser (FD-013, FD-017); the [Google-backed architecture](architecture/google-sheets-backend.md) owns that storage and transport design, and its authenticated route is still being proven (FD-014). It replaces the earlier expectation of a separate cloud database, not the financial and safety invariants.

Decision IDs (`FD-nnn`) cited in these documents refer to the maintainer's decision register, which is kept privately and is not published in this repository.

The following are different sources of truth, not competing ones:

- Reviewed repository: implementation, schema/migration definitions and design policy.
- User's private committed ledger: confirmed financial observations and cash inputs.
- Source evidence: provenance for an observation, subject to its declared confidence.
- Calculated views and device caches: rebuildable representations, never financial authority.

## Status vocabulary

- **Draft / proposed:** recommendation, not approved or implemented.
- **Accepted:** explicitly approved decision with date and rationale.
- **Implemented:** present in reviewed source; not necessarily verified in production.
- **Verified:** a named check passed with reproducible evidence and environment.
- **Blocked / not run:** required evidence or decision is missing; never means passed.
- **Superseded:** replaced by a linked, explicit decision; historical rationale remains.

Every future check report separates deterministic tests, browser simulation, deployed integration and manual-device evidence. Do not make one category stand in for another.
