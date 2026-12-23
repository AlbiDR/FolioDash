// How a control looks in each interaction state. Every control takes its states from here and nowhere else.
// Follows the app's contract (docs/design/interaction-coverage.md, ui/control-feedback.css): tint on hover and press,
// a 2px accent ring for focus, 50% when disabled (a primary button turns gray instead), 80% and an edge in the label's color when busy.
import { add, ref, frame, V } from "../file/lib.mjs";
import * as T from "./tokens.mjs";

export const STATES = ["Rest", "Hover", "Pressed", "Focus", "Disabled"];
const ring = (color = "color/accent") => ({ stroke: color, strokeWidth: T.stroke.focus });

const LOOKS = {
  // rows, cards and chosen thumbs: same behavior as a raised control, with the lighter edge
  surface: (s) => ({ ...LOOKS.raised(s), ...(s === "Focus" || s === "Busy" ? {} : { stroke: "edge/raised" }) }),
  raised: (s) => ({
    gradient: s === "Hover" ? ["control/hover-top", "control/hover-bottom"] : s === "Pressed" ? ["control/press-top", "control/press-bottom"] : ["control/top", "control/bottom"],
    depth: s === "Hover" ? "lift" : s === "Pressed" ? "well" : "control",
    ...(s === "Focus" ? ring() : s === "Busy" ? { stroke: "color/text", strokeWidth: 1 } : { stroke: "edge/control", strokeWidth: T.stroke.control }),
  }),
  primary: (s) => ({
    gradient: s === "Hover" ? ["primary/hover-top", "primary/hover-bottom"] : s === "Pressed" ? ["primary/press-top", "primary/press-bottom"] : ["primary/top", "color/accent"],
    depth: s === "Hover" ? "lift" : s === "Pressed" ? "well" : "control",
    // an accent ring would vanish into the accent fill, so focus on the primary button uses the label color
    ...(s === "Focus" ? ring("color/on-accent") : s === "Busy" ? { stroke: "color/on-accent", strokeWidth: 1 } : { stroke: "edge/primary", strokeWidth: T.stroke.control }),
  }),
  flat: (s) => ({
    ...(s === "Hover" ? { fill: "state/hover" } : s === "Pressed" ? { fill: "state/press", depth: "well" } : {}),
    ...(s === "Focus" ? ring() : {}),
  }),
  well: (s) => ({
    fill: "well/fill", depth: s === "Focus" ? "halo" : "well",
    stroke: s === "Focus" ? "color/accent" : s === "Invalid" ? "color/loss" : s === "Hover" ? "edge/control" : "edge/well", strokeWidth: T.stroke.control,
  }),
};

/** A frame for one control in one state. */
export function control(parent, kind, state, o) {
  const off = kind === "primary" && state === "Disabled"; // a faded blue still looked tappable
  const look = off ? { fill: "color/surface-2", stroke: "edge/card", strokeWidth: T.stroke.control } : LOOKS[kind](state);
  const f = frame(parent, { ...o, ...look });
  const opacity = off ? 1 : state === "Disabled" ? 0.5 : state === "Busy" && kind !== "primary" ? 0.8 : 1;
  add("node.set", { ids: [ref(f)], strokesIncluded: false }); // so focus never changes a control's size
  if (opacity !== 1) add("node.set", { ids: [ref(f)], opacity });
  return f;
}
