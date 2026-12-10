# Documentation map

Each rule has one authoritative home. Other documents link to that home rather than maintain competing definitions.

## Architecture

What the system is, its boundaries and its invariants.

| Document | Owns | Status |
|---|---|---|
| [CleanStack Architecture](architecture/cleanstack.md) | The authoritative reference: scope, principles, layers and dependency law, repository, financial and import contracts, writes, privacy, offline, backup, interface contracts, engineering standards, release gates, forbidden paths and decision status, with permanent rule IDs | Revision 2026-11-18, in force under the owner's delegation; owner confirmation still to be recorded |
| [Naming and structure contract](architecture/naming-contract.md) | File, folder, command and tag names, size limits, the shared vocabulary and the ratchet that enforces them | Implemented as a ratchet 2026-11-17; symbol-name lint planned |
| [Repository map](architecture/repository-map.md) | Generated folder tree and layer dependency diagram, taken from the real files and imports | Generated; `npm run verify:docs` fails when it is stale |
| [Session split design](architecture/session-split-design.md) | Measured anatomy of the three former oversized session classes, the split that was done, a shared-store design that was considered, the safety plan and the decisions it left | Implemented as a verbatim base-class split; the original proposal is kept |
| [Google-backed architecture](architecture/google-sheets-backend.md) | Selected GitHub/Sheets direction, data boundaries, credential correction and runtime proof gates; the Apps Script service was removed on 2026-11-19 | Direction selected; the direct route is not yet verified on real Google |
| [Work expenses tracker preparation](architecture/work-expenses-tracker.md) | Original parity scope, confirmed day semantics, workbook compatibility proposal and setup/view safeguards | Followed by authorised implementation; live expense proof pending |
| [Fideuram XLSX layout v1](architecture/fideuram-xlsx-layout.md) | Observed bank export layout, cell formats, reconciliation relations and proposed bank-adapter rules | Observed layout reference; parser and synthetic fixtures implemented, live acceptance separate |
| [Code consolidation](architecture/code-consolidation.md) | Audit baseline, confirmed defects, the phased consolidation of duplicated and dead code, and the owner decisions it needs | Plan 2026-12-07 on the exception branch `refactor/consolidation`; phase 1 done, later phases and owner decisions open |

## Design

How the interface looks, moves and is organised.

| Document | Owns | Status |
|---|---|---|
| [Structural UI and UX redesign](design/structural-ui-redesign.md) | Measured baseline, container policy, screen order, shell and per-destination structure, supersession scope and verification record for the 2026-11-08 redesign | Implemented 2026-11-08; emulated-browser results recorded in the document; physical-device, deployed, other-engine and screen-reader checks not done |
| [UI system](design/ui-system.md) | Type roles, shape and button rules, shared parts (key and value list, disclosure group, notices, tables, fields), container and hover policy, per-screen changes, measured evidence and what is not verified | Implemented 2026-11-08 and checked in an emulated browser; physical-device, deployed-origin and screen-reader checks open |
| [Astryx reference](design/astryx-reference.md) | Recurring external design references, adaptation rules and pattern register | Owner-directed reference; FolioDash's own contracts remain authoritative |
| [Component sources](design/component-sources.md) | The find-before-you-build rule, the seven approved component libraries, how to read and fetch their source, money-safety exclusions, licence notices and a correction to earlier no-copy statements | Owner direction 2026-12-06; inventory of already-ported files OPEN |
| [Mobile dashboard layout](design/mobile-dashboard.md) | Mobile card hierarchy, disclosure, readable metrics and responsive verification | Partly superseded 2026-11-08 by the structural redesign; reflow, type and touch rules remain; historical results retained |
| [Dashboard coherence](design/dashboard-coherence.md) | Product narrative, progressive bento hierarchy, consistent supporting workflows and detail refinement | Partly superseded 2026-11-08 by the structural redesign; product narrative and later financial/chart amendments remain; historical results retained |
| [Work expenses experience plan](design/work-expenses-experience.md) | Consolidated product narrative, navigation, bento composition, daily journeys, motion and implementation sequence; includes a static layout study | Partly superseded 2026-11-08 by the structural redesign for layout and order; domain, privacy and recovery rules remain; design rationale retained |
| [Interaction coverage](design/interaction-coverage.md) | Complete source control inventory, shared feedback contract, rendered discovery and state-by-state coverage gaps | Source audit and shared control implementation; browser evidence tracked in the document |
| [Motion layer](design/motion-layer.md) | Shared motion primitives, behaviour-neutral migration order, stylesheet owners and the proof each step needs | Steps 1 to 5 done 2026-11-19; step 4 closed without code |
| [Polished by default](design/polished-by-default.md) | Audit of motion against external dashboard references, motion by role as the default authoring layer, surface gaps, phases and owner decisions | Accepted by the owner 2026-11-26; phases 0 to 5 and 7 done, phase 6 done except its listed tail, phase 8 planned and not run |
| [Depth and hierarchy](design/depth-and-hierarchy.md) | Depth levels for cards, hero emphasis, card hover policy and edge contrast, from a comparison with a public dashboard | Draft 2026-11-19; not implemented, owner decisions open |
| [Consolidation plan](design/consolidation-plan.md) | Findings from nine reference passes, proposed contract amendments and the phase order for consolidating the interface into one composition | Proposal 2026-11-28; nothing approved or implemented |
| [Dense history and month-by-month views](design/dense-history-plan.md) | Cadence-agnostic ledger with as many dated statements as wanted, month closes, chained percentages, chart granularity, scale limits and the plan's review thread | Owner decisions D1 to D5 settled 2026-11-29 (FD-031); dated ledger and gated writer implemented; reporting, dashboard and quick add not built |
| [Design studies](design/design-studies.md) | What the chart look and Portfolio composition studies compared, what the owner chose or rejected, the values behind each choice and lessons for the next study, written for agents | Reference consolidated 2026-12-07; generators retired, recoverable from git |
| [Portfolio mobile redesign](design/portfolio-mobile-redesign.md) | Every decision, rejection and open question from the 2026-12-09 and 2026-12-10 redesign of the mobile Portfolio screen: page order, shared card rules, colour and fund palette, each card's layout and wording, conflicts with earlier decisions, and a difference-by-difference comparison with the original screen | Accepted by the owner as the design target 2026-12-10; decided on static mockups, not implemented |
| [Chart history journey](design/chart-history-journey.md) | Recorded-point hierarchy, optional illustrated gaps, complete journey, motion, visual references and verification | Implementation in progress 2026-12-06; interpolation decisions, contract amendment and full journey open |
| [Portfolio refinement](design/portfolio-refinement.md) | Actual dashboard refinements retaining the selected visual baseline: surface detail, readable chart inspection, search continuity and motion evidence | Implemented and verified locally 2026-11-21; CI and manual-device proof separate |

## Operations

How the project is run, verified, configured and released.

| Document | Owns | Status |
|---|---|---|
| [Work expenses implementation](operations/work-expenses.md) | Current tracker journey, reporting definitions, checked Google records, complete correction backup/recovery and evidence | Implemented locally; provider and physical-device acceptance pending |
| [Repository configuration](operations/repository-configuration.md) | GitHub variables, secrets, environments and the historical public-release gate | Existing Pages/main restriction inspected 2026-11-05; the Apps Script environment was removed with the service; required checks/reviews remain absent |
| [GitHub Actions](operations/github-actions.md) | The one workflow, Check and release: jobs, audit lanes, checked artifacts, cancellation, deployment guards and maintenance | One workflow with guarded deployment since 2026-12-09; evidence and remaining gates recorded with the change |
| [Checkpoints](operations/checkpoints.md) | Value-only checkpoints: what they are, where they are stored, safe saving, recovery exclusion and evidence | Implemented locally with synthetic data; real Google and window behaviour not verified |
| [Spreadsheet organization](operations/spreadsheet-organization.md) | Canonical cell formatting, source-backed duplicate consolidation and automatic versioned maintenance | Implemented and checked with synthetic data 2026-11-09; live Google formatting and existing-duplicate review unverified |
| [Google setup](operations/google-setup.md) | Owner steps in the owner's Google account, the remembered-connection design (FD-022) and its evidence | Synthetic proof performed 2026-11-01 and 2026-11-04; remembered connection implemented locally 2026-11-07 with real renewal NOT verified; consent screen published to production 2026-11-07, its effect not yet observed |
| [Privacy policy](operations/privacy-policy.md) | Evidence behind each claim on the published policy page, the owner decisions and what is still open | Page published 2026-11-07 and set as the consent screen's privacy link; not legal advice |
| [Installable app](operations/pwa.md) | Manifest, icons, service worker, offline behaviour and what is and is not verified | Built and checked in desktop Chrome (2026-11-02); not yet checked on Android or iOS |
| [Starting from Excel history](operations/importing-history.md) | Multiple bank exports, one-statement-per-sheet workbooks, date/cash review, confirmation and interrupted-save recovery | Implemented and checked locally with synthetic files; live Google and physical-device acceptance pending |
| [Synthetic onboarding acceptance](operations/onboarding-acceptance.md) | Generated device-test files, an isolated local Google-test build, expected financial results and live/emulator evidence | Synthetic Google create/save/read-back/replay passed on Android emulator; physical-device and deployed-origin acceptance pending |
| [Microanimations and interactions](operations/interactions.md) | Original 92 interaction/motion touchpoints, shared surface feedback, allocation inspection and reduced-motion verification | Implemented locally; physical Android and screen-reader verification pending |
| [Motion verification on other browsers and real devices](operations/motion-device-verification.md) | Phase 8 of the motion plan: what is and is not proven, a proposed device matrix, per-engine fallbacks, eleven scripts with expected results and evidence, a results table and the decisions taken | Closed 2026-11-27 without real-device runs; no result claimed |
| [Device check guide for the owner](operations/motion-device-checklist.md) | What the cross-engine audit now covers by itself, and the one optional five-minute phone check that is left | Closed 2026-11-27: automated (`audit:cross-engine`); the manual phone check was closed without being run |
| [Lighthouse verification](operations/lighthouse.md) | Reproducible audit settings, startup loading changes and measured evidence | Full production audits reached 100 in all four categories on mobile and desktop; mobile Performance varied 98-100 across runs |
| [Repository policy](operations/repository-policy.md) | Executable root/import rules, current content ownership, commands and enforcement limits | Implemented with deliberate violation tests; live acceptance separate |
| [Testing](operations/testing.md) | What each check proves and where it runs, the coverage and accessibility ratchets, property tests, the first mutation measurement and its ranked backlog, and the test approaches decided against | Implemented 2026-11-18; mutation backlog open |
| [Growth assessment](operations/scalability.md) | Synthetic history benchmark, measured bottlenecks, engineering changes and remaining capacity limits | Local Node measurements; browser/provider capacity unverified |
| [Dependency maintenance](operations/dependencies.md) | Security override rationale, removal conditions and dependency verification | minimatch alert patched; audit fails on moderate or greater severity |
| [Web quality contract](operations/web-quality.md) | User journeys, accessible presentation, measurement methods and release evidence | Proposed acceptance requirements |

## Authority and amendment

The CleanStack ADR is the canonical architecture proposal. Once accepted, subordinate documents and implementation must conform to it. An amendment must identify affected rules, consequences, tests and migration needs. An accepted historical decision is superseded explicitly, not silently rewritten.

FD-013 amends the initial provider-neutral draft: the user selected Google Sheets and Apps Script as the backend, with the interface managed through GitHub. The linked Google-backed architecture owns that concrete storage/transport proposal; it supersedes the earlier expectation of a separate cloud database, not the financial/safety invariants. FD-014 records the still-unverified authenticated route. This is a design amendment, not an implemented deployment.

Decision IDs (`FD-nnn`) cited in these documents refer to the owner's decision register, which is kept privately and is not published in this repository.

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
