// How a control looks in each interaction state. Every control takes its states from here and nowhere else.
// Follows the app's contract (docs/design/interaction-coverage.md, ui/control-feedback.css): tint on hover and press,
// a 2px accent ring outside the edge for focus, 50% and no depth when disabled (a primary button turns gray instead), 80% and an edge in the label's color when busy.
import { add, ref, frame, V } from "../file/lib.mjs";
import * as T from "./tokens.mjs";

export const STATES = ["Rest", "Hover", "Pressed", "Focus", "Disabled"];
const ring = { depth: "focus", clip: true }; // outside the edge, so it never covers a word or moves one
const edge = (stroke) => ({ stroke, strokeWidth: T.stroke.control });
// [rest, hover, press] of a filled control
const answer = (s, fill, depth, lifted) => ({
  gradient: s === "Hover" ? [`${fill}/hover-top`, `${fill}/hover-bottom`] : s === "Pressed" ? [`${fill}/press-top`, `${fill}/press-bottom`] : [`${fill}/top`, fill === "primary" ? "primary/bottom" : `${fill}/bottom`],
  ...(s === "Focus" ? ring : s === "Disabled" ? {} : { depth: s === "Hover" ? lifted : s === "Pressed" ? "well" : depth }),
});

const LOOKS = {
  // rows, cards and chosen thumbs: traced, resting on air
  surface: (s) => ({ ...answer(s, "control", "row", "float"), ...edge(s === "Busy" ? "color/text" : "edge/raised") }),
  // small buttons: cut, with a crisp lower edge
  raised: (s) => ({ ...answer(s, "control", "control", "lift"), ...edge(s === "Busy" ? "color/text" : "edge/control") }),
  primary: (s) => ({ ...answer(s, "primary", "primary", "primary-lift"), ...edge(s === "Busy" ? "color/on-primary" : "edge/primary") }),
  flat: (s) => (s === "Hover" ? { fill: "state/hover" } : s === "Pressed" ? { fill: "state/press", depth: "well" } : s === "Focus" ? { stroke: "color/accent", strokeWidth: T.stroke.focus } : {}), // nothing to stand outside of: the ring is the edge
  // the one thing with a full outline, so it reads as somewhere to type
  field: (s) => ({ ...(s === "Disabled" ? {} : { fill: s === "Focus" ? "field/fill-focus" : "field/fill" }), ...(s === "Focus" ? ring : s === "Disabled" ? {} : { depth: "field" }), ...edge(s === "Invalid" ? "color/loss" : s === "Hover" ? "edge/field-hover" : "edge/field") }),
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
