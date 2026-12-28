# FolioDash design

The source of the FolioDash design file (Tonal Stratamorphism). It reads the app and never changes it. All figures are the synthetic demo portfolio.

**To look at the design:** open `design/build/foliodash.figcraft`. Its first page links to every other page, and its Index page to every component.
**For an AI or a script:** read `design/build/INDEX.md`, then `design/build/index.json` for node numbers, then ask FigCraft about one node at a time. The rules are in `guides/3-rules.md`.

## Build and check

From the repository root:

    npm run build:design    # writes the file, a picture of each page and the index into design/build/
    npm run build:design -- --fresh   # the same, keeping nothing from the last build
    npm run audit:design    # checks the built file; every line must end "ok"
    npm run verify:design   # only the map and the icons against the app; part of npm run verify, and needs no FigCraft
    npm run build:icons     # writes the icons the app shows into the app, after a drawing changed

The build draws only the pages whose drawing changed, and takes a new picture only of pages that look different. A change to a shared part (tokens, icons, components) redraws every page, because it may show anywhere. What it keeps is in `build/drawn.figcraft`, `build/drawn.json` and `build/pictures.json`; `file/drawn.mjs` and `file/pictures.mjs` say how. Measured on 2026-12-28: 27 seconds with no change, 30 with one screen changed, 1 min 41 from nothing, against 5 min 48 before. One FigCraft stays open for the whole build (`file/session.mjs`); starting it again for each step was most of that time.

The build needs the FigCraft command line and Python 3. It replaces the file: if the file was changed in FigCraft since the last build, that copy is kept in `build/edited/`. `node design/drift.mjs` prints more about the comparison with the app.

Experiments do not belong in this folder: keep them outside the repository until they are part of the source.

`build/` is ignored by git and is never published. Everything in it can be made again from here, except the copies in `edited/`.

### Live pictures

Each proposal stands beside a photograph of the app. `npm run capture:live` takes them on the demo portfolio and writes them to `build/live/`, one folder per screen. Take them again after the app changes: the build says when they are older than the app.

## One source for each thing

| What                                    | Lives in                                      | Reaches the file as                                           |
| --------------------------------------- | --------------------------------------------- | ------------------------------------------------------------- |
| Colors, spaces, radii, type, depth      | `system/tokens.mjs`                           | variables and styles                                          |
| Motion                                  | the app's own `tokens.css`, read by `app.mjs` | the Motion variables                                          |
| Icons and marks                         | `system/{icons,soft,brand}.mjs`               | the Icons page; the app, through `app-icons.mjs`              |
| How a control looks in each state       | `system/states.mjs`                           | variants, with hover and press                                |
| Demo figures                            | `system/data.mjs`, `data/`                    | text                                                          |
| Components                              | `parts/`                                      | the Components page                                           |
| Which group a component is in           | `parts/catalog.mjs`                           | sections and Assets folders                                   |
| What each part becomes in the app       | `map/`                                        | descriptions, links, code connections, annotations, the Index |
| Which screens exist and what is undrawn | `file/inventory.mjs`                          | pages and "Still to draw"                                     |
| Screens                                 | `screens/`                                    | one page each                                                 |
| Guides and rules                        | `guides/`                                     | the Guides page                                               |

`file/` turns these into the design file: `lib.mjs` is the only one that knows FigCraft's commands, `document.mjs` writes the map into the components, and `organize.mjs` orders the pages and writes the index. `paths.mjs` holds every path.

## Adding something

1. Reuse a component or give it a variant: each piece is drawn once here and built once in code ([the rule](../docs/design/components.md#one-piece-one-component)). Otherwise add one in `parts/` with a group in `parts/catalog.mjs` and an entry in `map/component-entries.mjs`.
2. Draw the screen in `screens/` and list it in `file/inventory.mjs`.
3. Build, then check.

## Open

- Whether the soft gradients show bands needs a browser, on real screens.
