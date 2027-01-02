// Enforces the style contract (docs/architecture/cleanstack.md UXC-12). There is no record of exceptions: a
// duration, an easing or a colour must come from a token, and a layout property may animate only with a reasoned
// waiver written beside the declaration (see style-policy.ts). It also keeps the motion layer's owner table complete:
// every stylesheet that carries motion, including a `<style>` block in a page, has one owner (see motion-owners.ts).

import { readFileSync } from "node:fs";
import process from "node:process";
import { MOTION_OWNER_RECORD, motionOwnerProblems } from "./motion-owners.ts";
import { retiredMotionNames, scriptViolations, styleViolations, TOKEN_FILES, tokenDrift } from "./style-policy.ts";
import { steadyRootProblems } from "./widths/steady-root-policy.ts";
import { roomWidthProblems, sizeContainerProblems } from "./widths/room-policy.ts";
import { windowWidthProblems, WINDOW_WIDTHS_FILE } from "./widths/window-widths-policy.ts";
import { trackedFiles } from "../../lib/tracked-files.ts";

const tracked = trackedFiles().filter((file) => file.startsWith("src/"));

const stylesheets = tracked
  .filter((file) => file.endsWith(".css"))
  .map((path) => ({ path, text: readFileSync(path, "utf8") }));
// A page's own `<style>` blocks are stylesheets too, held to UXC-12. A standalone page defines the tokens it uses in
// its own `:root`, and any it shares with the token file must keep the same value.
const pageStyles = tracked
  .filter((file) => file.endsWith(".html"))
  .map((path) => ({
    path,
    text: [...readFileSync(path, "utf8").matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)]
      .map((match) => match[1] ?? "")
      .join("\n"),
  }));

const tokenFile = stylesheets.find((file) => file.path === TOKEN_FILES[0]);
// A size or a place that a script animates is held to the same rule as one in a stylesheet.
const scripts = tracked
  .filter((file) => /\.tsx?$/.test(file))
  .map((path) => ({ path, text: readFileSync(path, "utf8") }));
const breaches = [
  ...retiredMotionNames([...stylesheets, ...pageStyles, ...scripts]),
  ...scriptViolations(scripts),
  ...styleViolations([...stylesheets, ...pageStyles]),
  ...(tokenFile === undefined ? [] : tokenDrift(pageStyles, tokenFile)),
];
const unowned = motionOwnerProblems(
  [...stylesheets, ...pageStyles],
  readFileSync(MOTION_OWNER_RECORD, "utf8"),
  TOKEN_FILES,
);
if (breaches.length > 0) {
  console.error(
    `Style check failed: ${String(breaches.length)} breaches of UXC-12 or UXC-14. Use a token from src/interfaces/web/shared/tokens.css, animate transform and opacity, keep the rebound easing for a selected chart mark, keep what senses a pointer still, or explain a deliberate exception with /* style-allow layout-motion (or target-motion): reason */ above the declaration.\n${breaches.join("\n")}`,
  );
}
if (unowned.length > 0) {
  console.error(
    `Motion owner check failed: ${String(unowned.length)} problems. Every stylesheet that carries motion has exactly one row, with an owner, in the table of ${MOTION_OWNER_RECORD}, and the table lists nothing that no longer moves.\n${unowned.join("\n")}`,
  );
}
const widths = windowWidthProblems([...stylesheets, ...pageStyles, ...scripts]);
if (widths.length > 0) {
  console.error(
    `Window width check failed: ${String(widths.length)} media queries use a width that is not on the list. Use a query of ${WINDOW_WIDTHS_FILE}, by its name in a script, or useRoom or @container for the width of the part itself (docs/design/ui-system.md, UI-40).\n${widths.join("\n")}`,
  );
}
const rooms = [...sizeContainerProblems(stylesheets), ...roomWidthProblems(stylesheets, scripts)];
if (rooms.length > 0) {
  console.error(
    `Part width check failed: ${String(rooms.length)} problems. A long list says its width with useRoom (src/interfaces/web/shared/ui/window/use-room.ts), and its stylesheet asks for the same widths. Only a part that stays small or a page with charts is a size container, by its name on the list of scripts/verify/code/widths/room-policy.ts (docs/design/ui-system.md, UI-40).\n${rooms.join("\n")}`,
  );
}
const unsteady = steadyRootProblems([...stylesheets, ...pageStyles]);
if (unsteady.length > 0) {
  console.error(
    `Steady root check failed: ${String(unsteady.length)} values of the root follow the window's width, so Safari's engine decides every style of the page anew at each pixel of a resize. Give the value a step at a named window width instead (docs/design/ui-system.md, UI-64).\n${unsteady.join("\n")}`,
  );
}
if ([breaches, unowned, widths, rooms, unsteady].some((problems) => problems.length > 0)) process.exit(1);
console.log(
  `Style check passed: ${String(stylesheets.length)} stylesheets and ${String(scripts.length)} scripts, no breach of UXC-12; every motion stylesheet and page style has one owner, and every window width is on the list.`,
);
