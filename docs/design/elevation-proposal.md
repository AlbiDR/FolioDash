# Elevation scale proposal

Status: **Proposal, 2026-12-19. The hero and float tokens are built and pushed (`f80f498`); the card tier is amended to variant E after the owner's side-by-side pick, built and uncommitted. Decisions and the not-verified list are recorded in [UI history](ui-history.md#elevation-2026-12-19).**

This proposes a small, layered elevation scale for the surfaces that float, and leaves the surfaces that do not float alone. It builds on the depth tiers in [UI history](ui-history.md) (amendment 4: a surface takes exactly one tier) and does not replace them.

## Why

An audit of every shadow in `src/interfaces/web` on 2026-12-19 found:

- The system is deliberate. Flat has nothing, a card has one 1px edge (`--depth-card`) and no shadow, and the hero has one soft shadow (`--depth-hero`). Dark mode takes its depth from edges and surface steps.
- No theme draws more than one soft shadow at a time. `--depth-hero`, `--shadow-card`, `--shadow-card-lift` and `--glass-shadow` each hold a light layer and a dark layer, and the layer for the other theme is transparent. A real stack (a tight contact layer, a body and a wide ambient layer) does not exist anywhere. A single large blur is what makes a raised surface look pasted on.
- The floating surfaces take the single `--glass-shadow` (`0 10px 40px`): the navigation (`shell.css`), the top bar (`page-chrome.css`) and the section bar (`content-and-notices.css`). The chart tooltip takes `--shadow-card`.
- Some shadows sit outside the tiers: `--shadow-handle` has no dark pair, and two shadows are tinted with the accent (`--shadow-inspect`, `state-controls.css:56`).
- Several offsets are off the 4px grid (`0 6px`, `0 14px`, `0 0 0 2.5px`).

## What was read

| Source                                                                                | Used for                                                                                                                                                                                | Decision                                                                            |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [uitweak layered box-shadow guide](https://uitweak.com/blog/layered-box-shadow-guide) | The three roles (contact, body, ambient), opacity falling as blur grows, a tinted neutral rather than black, a constant layer count so transitions interpolate. Read through a summary. | Adopted for the floating tiers only.                                                |
| unslop skill (`~/.agents/skills/unslop`)                                              | Light shadows neutral, soft and small. Dark themes take depth from surface steps and hairlines. Colored glows and colored shadows removed. The 4px grid.                                | Authoritative on tint, dark mode and colour; overrides the guide where they differ. |
| Claymorphism guides (setproduct, The Plus Addons)                                     | Both say to avoid the style for dense tables, analytics and enterprise tools.                                                                                                           | Rejected.                                                                           |
| [Dell elevation](https://www.delldesignsystem.com/foundations/elevation/)             | Page returned one sentence and no values.                                                                                                                                               | Not used. Unread.                                                                   |

Astryx and the approved component libraries were not searched for an elevation pattern. This proposal does not add a component. Search them before building, in case one has a stack worth porting.

## Proposal

> Superseded on 2026-12-24 by the approved design: `shared/tokens.css` holds the depth of each tier, and [UI history](ui-history.md), "Colors and depth of the approved design", says how it is used. `--depth-flat` and `--shadow-tint` below no longer exist. The text is kept as the record of the proposal.

### Tiers

| Tier                   | Surfaces                                                                    | Change                                                                              |
| ---------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `--depth-flat`         | Rows, plain content                                                         | None                                                                                |
| `--depth-card`         | Cards, charts (edge only)                                                   | None                                                                                |
| `--depth-hero`         | The summary card, in the page flow                                          | Layered stack in light                                                              |
| `--depth-float` (new)  | The navigation, top bar, section bar, chart tooltip: what sits above the content | Layered stack in light, replaces `--glass-shadow` and the tooltip's `--shadow-card` |
| Overlay (modal, sheet) | None exists today                                                           | Not added. Add it with the first real overlay, not before.                          |

### Light theme values (starting points)

One neutral tint, held as bare channels so each layer sets its own alpha: `--shadow-tint: 16 19 28`, the graphite the edges already use. Offsets, blurs and spreads sit on the 4px grid. Opacity falls as blur grows. Spread is negative on the wider layers so the ambient layer stays under the surface on a busy page.

```css
--depth-hero:
  0 1px 2px rgb(var(--shadow-tint) / 0.12),
  0 8px 16px -4px rgb(var(--shadow-tint) / 0.14),
  0 24px 48px -12px rgb(var(--shadow-tint) / 0.16);

--depth-float:
  0 1px 2px rgb(var(--shadow-tint) / 0.1),
  0 8px 16px -4px rgb(var(--shadow-tint) / 0.08),
  0 16px 32px -8px rgb(var(--shadow-tint) / 0.1);
```

The hero stays the stronger of the two because it is the one surface that takes a shadow instead of an edge. The floating surfaces also carry their glass edge (`--glass-edge`), which stays.

### Dark theme

No change to the look. Dark keeps its edge and one dark shadow, as now (`0 14px 36px -10px` at 0.7 for the hero, `0 10px 40px` at 0.5 for glass). Light tints and white insets are not used, because dark shadows read only against a lighter page and the skill takes depth from surfaces and hairlines there. Each token keeps the same number of layers in both themes, filling the unused layers with `transparent`, so a theme switch and a hover transition interpolate layer to layer. The theme control already holds transitions off during the reveal.

### Clean-up that goes with it

1. `--shadow-handle` gets a `light-dark()` pair, like every other themed shadow.
2. `--shadow-card-lift` (card hover) keeps its edge-plus-shadow shape. Give it the same layer count as the token it transitions from (`--depth-card` plus nothing is one layer, hover is two), so the transition interpolates.
3. Off-grid offsets in `--shadow-card`, `--shadow-card-lift` and `--shadow-inspect` move to the 4px scale (`6px` to `4px` or `8px`, `14px` to `12px` or `16px`). Fractional focus-ring widths are left alone; they follow the interaction contract.

### Open questions for the owner

- **Accent-tinted shadows.** `--shadow-inspect` (chart inspection) and the primary button's hover shadow (`state-controls.css:56`) use the accent. The skill calls these colored shadows to remove. They also carry state feedback under [interaction coverage](interaction-coverage.md). Keep them as state signals, or move that signal to an edge and a surface step?
- **Does the hero need a stack, or a better edge?** On a graphite page, the current single shadow is nearly invisible in light (`0.3` with a `-8px` spread). A stack lifts it. An edge would be the cheaper alternative.
- **Card tier.** This proposal keeps cards edge-only. Moving cards to a two-layer shadow would be a separate decision with a larger blast radius, and no source read here asks for it.

## What a change would have to prove

- **Rendering:** both themes at 375px and 1440px, over the page background and over content scrolling under the navigation, in Chromium and WebKit. The values above are a first guess and must be adjusted by eye.
- **Contrast and edges:** the card edge contrast figures in `tokens.css` are untouched. The glass edge stays.
- **Fallbacks:** forced colours keep `--glass-shadow: none` for the new float token; reduced transparency keeps its opaque surfaces.
- **Motion:** card hover keeps its shadow and colour transitions, which UXC-12 allows as paint-only. If a measured frame cost appears on the dense Holdings or Month by month screens, move the shadow to the opacity of a pseudo-element as the layered-shadow guide suggests. Prove it with frame measurements in Chromium and WebKit, per [Motion layer](motion-layer.md).
- **Interaction inventory:** regenerate it and run the rendered audit if any control's hover or focus shadow changes.
- **Gates:** `npm run verify`, `npm run audit:*` on a fresh `npm run build`, and the record of this change in [UI history](ui-history.md) as an amendment, with the departure recorded.

## Not decided

Layered values, overlay tier, accent-tinted state shadows, and whether the hero stays shadow-based. No code changes until the owner settles these.
