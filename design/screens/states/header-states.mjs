// The header while something is asked: the bar itself, with the chip in its place. The chips' words are app/app-model.ts.
import { frame, instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import { fixes } from "../sections.mjs";
import { message, card, words, fix, full, WHOLE } from "../wrong-kit.mjs";

const CHIPS = [["Saved on this device · tap to sync", "Tap to sync"], ["Reconnect with Google", "Reconnect"], ["Google unavailable · device copy", "Device copy"], ["Sheet needs attention", "Needs attention"]];
/** One bar. `chip` is the words in it; the bar carries the first chip's words until they are changed here. */
function bar(p, place, Title, { back = "No", chip, status = chip ? "Shown" : "None", width = full, hidden, closed } = {}) {
  const b = instance(p, C["Top bar"], { Place: place, Back: back, Status: status, Title }, width);
  const own = place === "Phone" ? "Reconnect" : "Reconnect with Google";
  if (chip && chip !== own) fix(b, { type: "TEXT", text: own }, { characters: chip });
  if (hidden) fixes.push({ of: b, find: { name: "Privacy" }, props: { Icon: "eye-off" } });
  if (closed) fixes.push({ of: b, find: { name: "Sidebar" }, props: { Icon: "sidebar-closed" } });
  return b;
}
const LONG = "Month by month";
const notes = (p, c) => {
  const s = card(c, p, "Tooltips");
  for (const [what, list] of [["Status chip", ["Sync with Google now", "Where your data lives"]], ["Theme, following this device", ["Switch to dark", "Following this device: light"]], ["Theme, chosen by hand", ["Switch to light", "Follow this device (light)"]], ["Sidebar", ["Show sidebar", "Hide sidebar"]], ["Version chip", ["Built 22 Dec, 15:13 UTC. Press to dismiss."]]]) {
    const row = frame(s, { name: what, layout: "v", gap: "space/1" });
    words(row, what, "caption/semibold", "color/muted");
    const line = frame(row, { name: "Words", layout: "h", gap: "space/2", wrap: true });
    for (const Words of list) instance(line, C.Tooltip, { Words });
  }
};
const failed = (p, c) => message(c, p, "Info", { body: "Sample import history. Continue with Google to import your own history.", extra: "Google connection did not complete. Nothing was changed. Try again.", actions: [["Continue with Google"]] });
const skip = (p) => instance(p, C.Button, { Kind: "Secondary", Interaction: "Focus", Label: "Skip to content" });

export const phone = [
  CHIPS.map(([full_, short]) => ["Beside a long title: " + full_, (p) => bar(p, "Phone", LONG, { back: "Yes", chip: short })]),
  [["Nothing asked: one row", (p) => bar(p, "Phone", LONG, { back: "Yes" })],
   ["A title of two lines, with a status", (p) => bar(p, "Phone", "Global Small Caps", { back: "Yes", chip: "Reconnect" })],
   ["A screen with no way back", (p) => bar(p, "Phone", "Add a statement", { chip: "Tap to sync" })],
   ["Amounts hidden", (p) => bar(p, "Phone", LONG, { back: "Yes", hidden: true })]],
  [["Words on hover, or read out", notes], ["Signing in failed without a reason", failed]],
];
export const desktop = [
  ...CHIPS.map(([long]) => [["Status in the header: " + long, (p) => bar(p, "Desktop", LONG, { back: "Yes", chip: long }), WHOLE]]),
  [["A bar under 960px keeps the short words", (p) => bar(p, "Desktop", LONG, { back: "Yes", chip: "Tap to sync", width: { width: 880 } }), WHOLE]],
  [["A version that just arrived", (p) => bar(p, "Desktop", "Portfolio", { status: "Updated" }), WHOLE]],
  [["Sidebar hidden: the button brings it back", (p) => bar(p, "Desktop", "Portfolio", { closed: true }), WHOLE]],
  [["Words on hover, or read out", notes], ["Signing in failed without a reason", failed]],
  [["First press of Tab on any screen", skip]],
];
